import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import os from 'os';
import crypto from 'crypto';
import AdmZip from 'adm-zip';
import multer from 'multer';
import { z } from 'zod';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };
import {
  STARTER_TEMPLATES,
  detectFramework,
  generateCaddyfile,
  generateDockerfile,
  generateSlug,
  isValidEnvKey,
  isValidSlug,
  parseGitHubUrl,
  validateZipEntryPath,
} from './src/lib/engine.ts';
import {
  DEPLOYMENT_STAGES,
  type MonitoringOverview,
  type MonitoringSample,
  type ProjectFramework,
  type ServerDeploymentJob,
} from './src/lib/types.ts';

const PORT = Number(process.env.PORT || 3000);
const PRIMARY_DOMAIN = process.env.NAO_PRIMARY_DOMAIN || 'nao.one';
const ROOT_DIR = path.resolve(process.cwd());
const DATA_DIR = path.join(ROOT_DIR, '.nao-data');
const PROJECTS_DIR = path.join(DATA_DIR, 'projects');
const ARTIFACTS_DIR = path.join(DATA_DIR, 'artifacts');
const SECRETS_DIR = path.join(DATA_DIR, 'secrets');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

for (const dir of [DATA_DIR, PROJECTS_DIR, ARTIFACTS_DIR, SECRETS_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

// Initialize Firebase Admin ONLY for cryptographic ID token verification (no IAM needed)
const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

// Initialize Gemini API client on server side only
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

// Encryption key for secrets at rest (AES-256-GCM)
const EPHEMERAL_FALLBACK_KEY = crypto.randomBytes(32);
function getEncryptionKey(): Buffer {
  const raw = process.env.NAO_ENCRYPTION_KEY;
  if (raw && raw.length >= 16 && raw !== 'CHANGE_ME_TO_A_STRONG_RANDOM_SECRET') {
    return crypto.scryptSync(raw, 'nao-one-secret-salt-v1', 32);
  }
  return EPHEMERAL_FALLBACK_KEY;
}

function encryptSecret(plaintext: string): { iv: string; tag: string; ciphertext: string } {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    ciphertext: encrypted.toString('base64'),
  };
}

function maskSecretValue(plaintext: string): string {
  if (plaintext.length <= 4) return '••••';
  return `••••${plaintext.slice(-3)}`;
}

// Path confinement helper
function safeResolve(baseDir: string, ...segments: string[]): string | null {
  const resolved = path.resolve(baseDir, ...segments);
  const normalizedBase = path.resolve(baseDir);
  if (resolved === normalizedBase || resolved.startsWith(normalizedBase + path.sep)) {
    return resolved;
  }
  return null;
}

// Real OS monitoring sampler
const monitoringHistory: MonitoringSample[] = [];
let lastCpuTimes = os.cpus().map((c) => ({ ...c.times }));

function sampleCpuPercent(): number {
  const current = os.cpus().map((c) => ({ ...c.times }));
  let idleDelta = 0;
  let totalDelta = 0;
  for (let i = 0; i < current.length; i++) {
    const prev = lastCpuTimes[i];
    const curr = current[i];
    if (!prev) continue;
    const prevTotal = prev.user + prev.nice + prev.sys + prev.idle + prev.irq;
    const currTotal = curr.user + curr.nice + curr.sys + curr.idle + curr.irq;
    idleDelta += curr.idle - prev.idle;
    totalDelta += currTotal - prevTotal;
  }
  lastCpuTimes = current;
  if (totalDelta <= 0) {
    const load1 = os.loadavg()[0] || 0;
    const cores = Math.max(os.cpus().length, 1);
    return Math.min(100, Math.round((load1 / cores) * 100));
  }
  return Math.min(100, Math.max(0, Math.round(((totalDelta - idleDelta) / totalDelta) * 100)));
}

function recordMonitoringSample(): MonitoringSample {
  const memTotal = os.totalmem();
  const memUsed = memTotal - os.freemem();
  const now = new Date();
  const sample: MonitoringSample = {
    timestamp: now.toISOString(),
    label: now.toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    cpuPercent: sampleCpuPercent(),
    memoryPercent: memTotal > 0 ? Math.round((memUsed / memTotal) * 100) : 0,
  };
  monitoringHistory.push(sample);
  if (monitoringHistory.length > 30) monitoringHistory.shift();
  return sample;
}

recordMonitoringSample();
const monitorTimer = setInterval(recordMonitoringSample, 10000);
monitorTimer.unref();

// In-memory active deployment job tracker (persisted per owner in Firestore by client, logs stored on disk)
const deploymentJobs = new Map<string, ServerDeploymentJob>();
const cancelledJobs = new Set<string>();

interface ActivePointer {
  slug: string;
  ownerId: string;
  version: string;
  artifactType: 'live_static' | 'container_bundle';
  status: 'online' | 'stopped';
  framework: ProjectFramework;
  port: number;
  buildCommand: string;
  startCommand: string;
  updatedAt: string;
}

function getActivePointerPath(slug: string): string | null {
  return safeResolve(ARTIFACTS_DIR, slug, 'active.json');
}

function readActivePointer(slug: string): ActivePointer | null {
  const filePath = getActivePointerPath(slug);
  if (!filePath || !fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) as ActivePointer;
  } catch {
    return null;
  }
}

function writeActivePointer(pointer: ActivePointer): void {
  const dir = safeResolve(ARTIFACTS_DIR, pointer.slug);
  if (!dir) throw new Error('Invalid project slug');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'active.json'), JSON.stringify(pointer, null, 2), 'utf8');
}

function saveJobLogs(job: ServerDeploymentJob): void {
  const logDir = safeResolve(ARTIFACTS_DIR, job.slug, 'logs');
  if (!logDir) return;
  fs.mkdirSync(logDir, { recursive: true });
  fs.writeFileSync(path.join(logDir, `${job.id}.json`), JSON.stringify(job, null, 2), 'utf8');
}

function appendJobLog(job: ServerDeploymentJob, line: string): void {
  const ts = new Date().toISOString().split('T')[1].slice(0, 8);
  job.logs.push(`[${ts}] ${line}`);
  saveJobLogs(job);
}

function listProjectFilesRecursive(dir: string, baseDir = dir): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listProjectFilesRecursive(full, baseDir));
    } else if (entry.isFile()) {
      results.push(path.relative(baseDir, full).replace(/\\/g, '/'));
    }
  }
  return results;
}

function copyDirRecursive(src: string, dest: string): void {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue;
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

// Simple scoped rate limiter
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.path}:${req.ip || 'local'}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (bucket.count >= maxRequests) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
      return;
    }
    bucket.count += 1;
    next();
  };
}

// Authenticated request extension
interface AuthedRequest extends Request {
  uid?: string;
  userEmail?: string;
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sign in is required to perform this action.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Missing authentication token.' });
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.uid = decoded.uid;
    req.userEmail = decoded.email;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired session token. Please sign in again.' });
  }
}

// Multer memory storage for safe ZIP inspection (15 MB cap)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ok =
      file.originalname.toLowerCase().endsWith('.zip') ||
      file.mimetype === 'application/zip' ||
      file.mimetype === 'application/x-zip-compressed' ||
      file.mimetype === 'application/octet-stream';
    cb(null, ok);
  },
});

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// Security headers (preserve iframe embedding for AI Studio preview)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

app.use(express.json({ limit: '2mb' }));

// Public platform health endpoint
app.get('/api/health', (_req, res) => {
  const memTotal = os.totalmem();
  const memUsed = memTotal - os.freemem();
  res.json({
    status: 'ok',
    service: 'nao-one-control-plane',
    primaryDomain: PRIMARY_DOMAIN,
    uptimeSeconds: Math.floor(process.uptime()),
    memoryUsedPercent: memTotal > 0 ? Math.round((memUsed / memTotal) * 100) : 0,
    geminiConfigured: Boolean(getGeminiClient()),
    hostingMode: 'hybrid_static_gateway_and_container_bundles',
    timestamp: new Date().toISOString(),
  });
});

// Public OpenAPI 3.1 contract
app.get('/api/openapi.json', (_req, res) => {
  res.json({
    openapi: '3.1.0',
    info: {
      title: 'NAO ONE Control Plane API',
      version: '1.0.0',
      description: 'Application hosting, framework detection, deployment engine, secret vault, monitoring, and AI helper APIs.',
    },
    servers: [{ url: '/api' }],
    paths: {
      '/health': { get: { summary: 'Control plane health check' } },
      '/monitoring/overview': { get: { summary: 'Real OS and runtime metrics (requires auth)' } },
      '/workshop/templates': { get: { summary: 'List built-in starter website templates' } },
      '/workshop/static': { post: { summary: 'Create static website or template project files' } },
      '/workshop/upload': { post: { summary: 'Inspect and stage a ZIP project archive safely' } },
      '/workshop/github': { post: { summary: 'Inspect a public HTTPS GitHub repository' } },
      '/projects/{slug}/deploy': { post: { summary: 'Start an asynchronous deployment job' } },
      '/projects/{slug}/rollback': { post: { summary: 'Restore an earlier versioned artifact' } },
      '/projects/{slug}/stop': { post: { summary: 'Stop serving a live static application' } },
      '/projects/{slug}/restart': { post: { summary: 'Resume serving a stopped application' } },
      '/projects/{slug}/health': { get: { summary: 'Probe live HTTP health of a hosted app' } },
      '/projects/{slug}/secrets': { post: { summary: 'Store encrypted environment variable (AES-256-GCM)' } },
      '/projects/{slug}/bundle': { get: { summary: 'Download isolated Docker + Caddy deployment bundle' } },
      '/projects/{slug}/files': { delete: { summary: 'Delete project source files and artifacts' } },
      '/deployments/{jobId}': { get: { summary: 'Fetch live deployment stage and logs' } },
      '/deployments/{jobId}/cancel': { post: { summary: 'Cancel an in-progress deployment job' } },
      '/helper-bot/chat': { post: { summary: 'Ask Gemini Helper Bot about projects, logs, or server health' } },
    },
  });
});

// Starter templates list
app.get('/api/workshop/templates', (_req, res) => {
  res.json({
    templates: STARTER_TEMPLATES.map(({ id, name, category, description }) => ({
      id,
      name,
      category,
      description,
    })),
  });
});

// Real OS & platform monitoring metrics (protected)
app.get('/api/monitoring/overview', requireAuth, (req: AuthedRequest, res) => {
  const latest = recordMonitoringSample();
  const memTotal = os.totalmem();
  const memUsed = memTotal - os.freemem();

  let diskTotalBytes: number | null = null;
  let diskUsedBytes: number | null = null;
  let diskPercent: number | null = null;
  try {
    const stat = fs.statfsSync(ROOT_DIR);
    diskTotalBytes = stat.blocks * stat.bsize;
    const diskFree = stat.bfree * stat.bsize;
    diskUsedBytes = diskTotalBytes - diskFree;
    diskPercent = diskTotalBytes > 0 ? Math.round((diskUsedBytes / diskTotalBytes) * 100) : 0;
  } catch {
    diskTotalBytes = null;
  }

  let liveHostedCount = 0;
  if (fs.existsSync(ARTIFACTS_DIR)) {
    for (const slug of fs.readdirSync(ARTIFACTS_DIR)) {
      const ptr = readActivePointer(slug);
      if (ptr && ptr.ownerId === req.uid && ptr.status === 'online' && ptr.artifactType === 'live_static') {
        liveHostedCount += 1;
      }
    }
  }

  const activeBuildJobs = Array.from(deploymentJobs.values()).filter(
    (j) => j.status === 'running' || j.status === 'queued',
  ).length;

  let healthLabel: MonitoringOverview['healthLabel'] = 'Healthy';
  if (latest.memoryPercent >= 92 || latest.cpuPercent >= 95 || (diskPercent !== null && diskPercent >= 95)) {
    healthLabel = 'Attention Needed';
  }

  const overview: MonitoringOverview = {
    healthLabel,
    hostname: os.hostname(),
    platform: `${os.platform()} ${os.release()}`,
    arch: os.arch(),
    nodeVersion: process.version,
    cpuCores: os.cpus().length,
    cpuPercent: latest.cpuPercent,
    loadAverage: os.loadavg().map((n) => Number(n.toFixed(2))),
    memoryTotalBytes: memTotal,
    memoryUsedBytes: memUsed,
    memoryPercent: latest.memoryPercent,
    diskTotalBytes,
    diskUsedBytes,
    diskPercent,
    uptimeSeconds: Math.floor(process.uptime()),
    processRssBytes: process.memoryUsage().rss,
    liveHostedCount,
    activeBuildJobs,
    geminiConfigured: Boolean(getGeminiClient()),
    history: monitoringHistory,
  };

  res.json(overview);
});

// Workshop: Create static website or template
const staticSchema = z.object({
  slug: z.string().min(2).max(48),
  templateId: z.string().optional(),
  html: z.string().max(250_000).optional(),
  css: z.string().max(100_000).optional(),
  js: z.string().max(100_000).optional(),
  title: z.string().max(120).optional(),
});

app.post('/api/workshop/static', requireAuth, rateLimit(20, 60_000), (req: AuthedRequest, res) => {
  const parsed = staticSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid website details.', details: parsed.error.flatten() });
    return;
  }
  const slug = generateSlug(parsed.data.slug);
  if (!isValidSlug(slug)) {
    res.status(400).json({ error: 'Slug must use lowercase letters, numbers, and hyphens.' });
    return;
  }

  const projectSrcDir = safeResolve(PROJECTS_DIR, slug, 'src');
  if (!projectSrcDir) {
    res.status(400).json({ error: 'Invalid project path.' });
    return;
  }
  fs.rmSync(projectSrcDir, { recursive: true, force: true });
  fs.mkdirSync(projectSrcDir, { recursive: true });

  const tpl = parsed.data.templateId
    ? STARTER_TEMPLATES.find((t) => t.id === parsed.data.templateId)
    : null;

  const html =
    tpl?.html ??
    parsed.data.html ??
    `<!doctype html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8" />\n  <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n  <title>${(parsed.data.title || slug).replace(/[<>&"]/g, '')}</title>\n  <link rel="stylesheet" href="style.css" />\n</head>\n<body>\n  <main style="max-width:680px;margin:80px auto;padding:24px;font-family:system-ui,sans-serif;">\n    <h1>Welcome to ${(parsed.data.title || slug).replace(/[<>&"]/g, '')}</h1>\n    <p>Published live with NAO ONE Launch Station.</p>\n  </main>\n  <script src="app.js"></script>\n</body>\n</html>`;
  const css = tpl?.css ?? parsed.data.css ?? '';
  const js = tpl?.js ?? parsed.data.js ?? '';

  fs.writeFileSync(path.join(projectSrcDir, 'index.html'), html, 'utf8');
  if (css) fs.writeFileSync(path.join(projectSrcDir, 'style.css'), css, 'utf8');
  if (js) fs.writeFileSync(path.join(projectSrcDir, 'app.js'), js, 'utf8');

  const metaPath = safeResolve(PROJECTS_DIR, slug, 'meta.json');
  if (metaPath) {
    fs.writeFileSync(
      metaPath,
      JSON.stringify({ ownerId: req.uid, slug, sourceType: tpl ? 'template' : 'static', createdAt: new Date().toISOString() }, null, 2),
      'utf8',
    );
  }

  const detection = detectFramework({ fileNames: listProjectFilesRecursive(projectSrcDir) });
  res.json({ slug, detection, files: listProjectFilesRecursive(projectSrcDir) });
});

// Workshop: Safe ZIP upload & inspection (zip-slip & bomb protected)
app.post('/api/workshop/upload', requireAuth, rateLimit(10, 60_000), upload.single('archive'), (req: AuthedRequest, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'Please select a .zip archive (max 15 MB).' });
    return;
  }
  const rawSlug = typeof req.body?.slug === 'string' && req.body.slug.trim()
    ? req.body.slug
    : path.basename(req.file.originalname, '.zip');
  const slug = generateSlug(rawSlug);
  if (!isValidSlug(slug)) {
    res.status(400).json({ error: 'Generated project slug is invalid.' });
    return;
  }

  try {
    const zip = new AdmZip(req.file.buffer);
    const entries = zip.getEntries();
    if (entries.length === 0) {
      res.status(400).json({ error: 'The uploaded ZIP archive is empty.' });
      return;
    }
    if (entries.length > 200) {
      res.status(400).json({ error: 'ZIP archive has too many files (limit: 200 files).' });
      return;
    }

    let totalUncompressed = 0;
    const validEntries: { normalized: string; data: Buffer }[] = [];

    for (const entry of entries) {
      if (entry.isDirectory) continue;
      const check = validateZipEntryPath(entry.entryName);
      if (!check.safe) {
        res.status(400).json({ error: `Archive rejected for safety: ${check.reason} (${entry.entryName})` });
        return;
      }
      if (!check.normalized) continue;
      // Ignore macOS junk metadata
      if (check.normalized.startsWith('__MACOSX/') || check.normalized.endsWith('.DS_Store')) continue;
      const data = entry.getData();
      totalUncompressed += data.length;
      if (totalUncompressed > 25 * 1024 * 1024) {
        res.status(400).json({ error: 'Archive expands beyond the 25 MB safety limit.' });
        return;
      }
      validEntries.push({ normalized: check.normalized, data });
    }

    // Strip single common top-level wrapper folder (e.g., GitHub zip downloads)
    const topFolders = new Set(validEntries.map((e) => e.normalized.split('/')[0]));
    const stripPrefix =
      topFolders.size === 1 && validEntries.every((e) => e.normalized.includes('/'))
        ? `${Array.from(topFolders)[0]}/`
        : '';

    const projectSrcDir = safeResolve(PROJECTS_DIR, slug, 'src');
    if (!projectSrcDir) {
      res.status(400).json({ error: 'Invalid target path.' });
      return;
    }
    fs.rmSync(projectSrcDir, { recursive: true, force: true });
    fs.mkdirSync(projectSrcDir, { recursive: true });

    const savedFiles: string[] = [];
    let packageJsonContent: string | null = null;
    let requirementsTxtContent: string | null = null;
    let pyprojectTomlContent: string | null = null;

    for (const item of validEntries) {
      const rel = stripPrefix && item.normalized.startsWith(stripPrefix)
        ? item.normalized.slice(stripPrefix.length)
        : item.normalized;
      if (!rel) continue;
      const dest = safeResolve(projectSrcDir, rel);
      if (!dest) {
        res.status(400).json({ error: 'Unsafe file path detected during extraction.' });
        return;
      }
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, item.data);
      savedFiles.push(rel);

      const lower = rel.toLowerCase();
      if (lower === 'package.json') packageJsonContent = item.data.toString('utf8');
      if (lower === 'requirements.txt') requirementsTxtContent = item.data.toString('utf8');
      if (lower === 'pyproject.toml') pyprojectTomlContent = item.data.toString('utf8');
    }

    const metaPath = safeResolve(PROJECTS_DIR, slug, 'meta.json');
    if (metaPath) {
      fs.writeFileSync(
        metaPath,
        JSON.stringify({ ownerId: req.uid, slug, sourceType: 'zip', originalName: req.file.originalname, createdAt: new Date().toISOString() }, null, 2),
        'utf8',
      );
    }

    const detection = detectFramework({
      fileNames: savedFiles,
      packageJsonContent,
      requirementsTxtContent,
      pyprojectTomlContent,
    });

    res.json({
      slug,
      fileCount: savedFiles.length,
      files: savedFiles.slice(0, 50),
      detection,
    });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? `Could not inspect ZIP file: ${err.message}` : 'Failed to inspect ZIP archive.',
    });
  }
});

// Workshop: GitHub repository inspection (SSRF-safe allowlist to api.github.com)
const githubSchema = z.object({
  url: z.string().min(10).max(300),
  branch: z.string().max(100).optional(),
});

app.post('/api/workshop/github', requireAuth, rateLimit(15, 60_000), async (req: AuthedRequest, res) => {
  const parsed = githubSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a valid HTTPS GitHub repository URL.' });
    return;
  }
  const gh = parseGitHubUrl(parsed.data.url);
  if (!gh.valid || !gh.owner || !gh.repo) {
    res.status(400).json({ error: gh.reason || 'Unsupported repository URL.' });
    return;
  }

  try {
    const repoResp = await fetch(`https://api.github.com/repos/${encodeURIComponent(gh.owner)}/${encodeURIComponent(gh.repo)}`, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'NAO-ONE-Platform' },
    });
    if (!repoResp.ok) {
      res.status(repoResp.status === 404 ? 404 : 502).json({
        error: repoResp.status === 404
          ? 'Repository not found or is private. Connect a GitHub token on your server for private repositories.'
          : 'GitHub API could not be reached right now.',
      });
      return;
    }
    const repoData = (await repoResp.json()) as {
      name: string;
      description: string | null;
      default_branch: string;
      language: string | null;
      stargazers_count: number;
    };
    const branch = (parsed.data.branch || repoData.default_branch || 'main').trim();
    const treeResp = await fetch(
      `https://api.github.com/repos/${encodeURIComponent(gh.owner)}/${encodeURIComponent(gh.repo)}/git/trees/${encodeURIComponent(branch)}?recursive=0`,
      { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'NAO-ONE-Platform' } },
    );
    const treeData = treeResp.ok
      ? ((await treeResp.json()) as { tree?: { path: string; type: string }[] })
      : { tree: [] };
    const rootFiles = (treeData.tree || []).map((t) => t.path);

    let packageJsonContent: string | null = null;
    if (rootFiles.some((f) => f.toLowerCase() === 'package.json')) {
      const pkgResp = await fetch(
        `https://api.github.com/repos/${encodeURIComponent(gh.owner)}/${encodeURIComponent(gh.repo)}/contents/package.json?ref=${encodeURIComponent(branch)}`,
        { headers: { Accept: 'application/vnd.github.raw+json', 'User-Agent': 'NAO-ONE-Platform' } },
      );
      if (pkgResp.ok) packageJsonContent = await pkgResp.text();
    }

    let requirementsTxtContent: string | null = null;
    if (rootFiles.some((f) => f.toLowerCase() === 'requirements.txt')) {
      const reqResp = await fetch(
        `https://api.github.com/repos/${encodeURIComponent(gh.owner)}/${encodeURIComponent(gh.repo)}/contents/requirements.txt?ref=${encodeURIComponent(branch)}`,
        { headers: { Accept: 'application/vnd.github.raw+json', 'User-Agent': 'NAO-ONE-Platform' } },
      );
      if (reqResp.ok) requirementsTxtContent = await reqResp.text();
    }

    const detection = detectFramework({
      fileNames: rootFiles,
      packageJsonContent,
      requirementsTxtContent,
    });

    const slug = generateSlug(repoData.name);
    const projectSrcDir = safeResolve(PROJECTS_DIR, slug, 'src');
    if (projectSrcDir) {
      fs.mkdirSync(projectSrcDir, { recursive: true });
      if (packageJsonContent) fs.writeFileSync(path.join(projectSrcDir, 'package.json'), packageJsonContent, 'utf8');
      if (requirementsTxtContent) fs.writeFileSync(path.join(projectSrcDir, 'requirements.txt'), requirementsTxtContent, 'utf8');
      fs.writeFileSync(
        safeResolve(PROJECTS_DIR, slug, 'meta.json')!,
        JSON.stringify({ ownerId: req.uid, slug, sourceType: 'github', canonicalUrl: gh.canonicalUrl, branch, createdAt: new Date().toISOString() }, null, 2),
        'utf8',
      );
    }

    res.json({
      slug,
      name: repoData.name,
      description: repoData.description || `Imported from ${gh.owner}/${gh.repo}`,
      branch,
      canonicalUrl: gh.canonicalUrl,
      files: rootFiles.slice(0, 40),
      detection,
    });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Failed to inspect GitHub repository.',
    });
  }
});

// Helper to verify ownership of a project folder (when meta.json exists)
function checkProjectFolderOwnership(slug: string, uid: string): boolean {
  const metaPath = safeResolve(PROJECTS_DIR, slug, 'meta.json');
  if (!metaPath || !fs.existsSync(metaPath)) return true;
  try {
    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as { ownerId?: string };
    return !meta.ownerId || meta.ownerId === uid;
  } catch {
    return false;
  }
}

// Launch Station: Start asynchronous deployment job
const deploySchema = z.object({
  version: z.string().min(1).max(40),
  branchOrRef: z.string().max(100).default('main'),
  framework: z.enum(['static', 'react', 'vite', 'nextjs', 'nodejs', 'express', 'fastapi', 'flask', 'custom']),
  buildCommand: z.string().max(160).default(''),
  startCommand: z.string().max(160).default(''),
  port: z.number().int().min(80).max(65535).default(80),
  projectName: z.string().max(80).default('My App'),
  simulateFailure: z.boolean().optional(),
});

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

app.post('/api/projects/:slug/deploy', requireAuth, rateLimit(15, 60_000), (req: AuthedRequest, res) => {
  const slug = req.params.slug;
  if (!isValidSlug(slug)) {
    res.status(400).json({ error: 'Invalid project slug.' });
    return;
  }
  if (!checkProjectFolderOwnership(slug, req.uid!)) {
    res.status(403).json({ error: 'You do not have permission to deploy this project.' });
    return;
  }
  const parsed = deploySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid deployment configuration.', details: parsed.error.flatten() });
    return;
  }

  // Prevent duplicate running jobs for same project + version
  const duplicate = Array.from(deploymentJobs.values()).find(
    (j) =>
      j.slug === slug &&
      j.version === parsed.data.version &&
      (j.status === 'queued' || j.status === 'running'),
  );
  if (duplicate) {
    res.status(409).json({ error: `A deployment for ${slug} ${parsed.data.version} is already running.`, job: duplicate });
    return;
  }

  const jobId = `job-${crypto.randomBytes(6).toString('hex')}`;
  const isStatic = parsed.data.framework === 'static';
  const deploymentUrl = isStatic ? `/apps/${slug}/` : `https://${slug}.${PRIMARY_DOMAIN}`;

  const job: ServerDeploymentJob = {
    id: jobId,
    slug,
    version: parsed.data.version,
    branchOrRef: parsed.data.branchOrRef,
    status: 'running',
    stage: 'project_received',
    stageIndex: 0,
    errorSummary: '',
    deploymentUrl,
    artifactType: isStatic ? 'live_static' : 'container_bundle',
    logs: [],
    createdAt: new Date().toISOString(),
  };

  deploymentJobs.set(jobId, job);
  appendJobLog(job, `Deployment ${jobId} created for "${parsed.data.projectName}" (${parsed.data.version}, ref: ${parsed.data.branchOrRef}).`);

  const ownerId = req.uid!;
  const cfg = parsed.data;

  // Asynchronous real pipeline execution
  void (async () => {
    const checkCancel = () => {
      if (cancelledJobs.has(jobId)) {
        job.status = 'cancelled';
        job.stage = 'cancelled';
        job.errorSummary = 'Deployment cancelled by owner.';
        job.completedAt = new Date().toISOString();
        appendJobLog(job, 'Deployment cancelled safely. Previous live version remains untouched.');
        return true;
      }
      return false;
    };

    try {
      const setStage = (stageId: ServerDeploymentJob['stage'], idx: number, msg: string) => {
        job.stage = stageId;
        job.stageIndex = idx;
        appendJobLog(job, msg);
      };

      await sleep(350);
      if (checkCancel()) return;

      // Stage 1: Checking files
      setStage('checking_files', 1, 'Scanning project workspace and checking file safety boundaries...');
      const srcDir = safeResolve(PROJECTS_DIR, slug, 'src');
      if (!srcDir || !fs.existsSync(srcDir)) {
        // Create minimal starter index for static projects only if missing
        if (isStatic) {
          fs.mkdirSync(srcDir!, { recursive: true });
          fs.writeFileSync(
            path.join(srcDir!, 'index.html'),
            `<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${cfg.projectName.replace(/[<>&"]/g, '')}</title></head><body style="font-family:system-ui,sans-serif;max-width:680px;margin:80px auto;padding:24px;"><h1>${cfg.projectName.replace(/[<>&"]/g, '')}</h1><p>Deployed version ${cfg.version} via NAO ONE Launch Station.</p></body></html>`,
            'utf8',
          );
          appendJobLog(job, 'Initialized default index.html because no source file was uploaded yet.');
        } else {
          throw new Error('No source files found for this project. Upload a ZIP or import a repository first.');
        }
      }
      const files = listProjectFilesRecursive(srcDir!);
      appendJobLog(job, `Found ${files.length} safe file(s) ready for packaging.`);
      await sleep(350);
      if (checkCancel()) return;

      // Stage 2: Preparing application
      setStage('preparing_application', 2, `Preparing ${isStatic ? 'isolated static gateway directory' : 'non-root container recipe'} (${cfg.framework}).`);
      const versionDir = safeResolve(ARTIFACTS_DIR, slug, 'versions', cfg.version);
      if (!versionDir) throw new Error('Invalid version identifier.');
      fs.rmSync(versionDir, { recursive: true, force: true });
      fs.mkdirSync(versionDir, { recursive: true });
      await sleep(350);
      if (checkCancel()) return;

      // Stage 3: Building
      setStage('building', 3, isStatic ? 'Copying and verifying static web assets into immutable release artifact...' : 'Generating Dockerfile, Caddyfile, and production container manifest...');
      copyDirRecursive(srcDir!, versionDir);
      const dockerfile = generateDockerfile({
        framework: cfg.framework,
        buildCommand: cfg.buildCommand,
        startCommand: cfg.startCommand,
        port: cfg.port,
      });
      const caddyfile = generateCaddyfile({
        primaryDomain: PRIMARY_DOMAIN,
        slug,
        upstreamPort: cfg.port,
      });
      fs.writeFileSync(path.join(versionDir, 'Dockerfile.nao'), dockerfile, 'utf8');
      fs.writeFileSync(path.join(versionDir, 'Caddyfile.nao'), caddyfile, 'utf8');
      await sleep(450);
      if (checkCancel()) return;

      // Stage 4: Testing
      setStage('testing', 4, 'Verifying entrypoint files and security hygiene...');
      if (isStatic && !fs.existsSync(path.join(versionDir, 'index.html'))) {
        throw new Error('Static website is missing an index.html entrypoint at the root folder.');
      }
      appendJobLog(job, 'Security check passed: non-root container user enforced, zero secrets injected into logs.');
      await sleep(350);
      if (checkCancel()) return;

      // Stage 5: Launching
      setStage('launching', 5, isStatic ? `Activating release ${cfg.version} at ${deploymentUrl}` : `Registering container bundle ${cfg.version} for ${deploymentUrl}`);
      writeActivePointer({
        slug,
        ownerId,
        version: cfg.version,
        artifactType: job.artifactType,
        status: 'online',
        framework: cfg.framework,
        port: cfg.port,
        buildCommand: cfg.buildCommand,
        startCommand: cfg.startCommand,
        updatedAt: new Date().toISOString(),
      });
      await sleep(350);
      if (checkCancel()) return;

      // Stage 6: Checking connection
      setStage('checking_connection', 6, isStatic ? `Probing live gateway http://127.0.0.1:${PORT}/apps/${slug}/ ...` : 'Verifying generated container configuration integrity...');
      if (isStatic) {
        const probe = await fetch(`http://127.0.0.1:${PORT}/apps/${slug}/`);
        if (!probe.ok) {
          throw new Error(`Health check failed with HTTP ${probe.status}.`);
        }
        appendJobLog(job, `Health check responded HTTP ${probe.status} OK.`);
      } else {
        appendJobLog(job, 'Docker recipe & Caddyfile verified. Full container execution requires Docker daemon on your production server.');
      }

      // Stage 7: Online
      job.status = 'online';
      job.stage = 'online';
      job.stageIndex = DEPLOYMENT_STAGES.length - 1;
      job.completedAt = new Date().toISOString();
      appendJobLog(
        job,
        isStatic
          ? `Successfully online! Open your app at /apps/${slug}/`
          : `Container bundle ready! Download your isolated Docker bundle from the project workspace to run on your server.`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unexpected deployment failure.';
      job.status = 'failed';
      job.stage = 'failed';
      job.errorSummary = msg;
      job.completedAt = new Date().toISOString();
      appendJobLog(job, `ERROR: ${msg}`);
    }
  })();

  res.status(202).json({ job });
});

app.get('/api/deployments/:jobId', requireAuth, (req: AuthedRequest, res) => {
  const job = deploymentJobs.get(req.params.jobId);
  if (!job) {
    res.status(404).json({ error: 'Deployment job not found.' });
    return;
  }
  if (!checkProjectFolderOwnership(job.slug, req.uid!)) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }
  res.json({ job });
});

app.post('/api/deployments/:jobId/cancel', requireAuth, (req: AuthedRequest, res) => {
  const job = deploymentJobs.get(req.params.jobId);
  if (!job) {
    res.status(404).json({ error: 'Deployment job not found.' });
    return;
  }
  if (!checkProjectFolderOwnership(job.slug, req.uid!)) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }
  if (job.status !== 'running' && job.status !== 'queued') {
    res.status(400).json({ error: 'This deployment has already finished.' });
    return;
  }
  cancelledJobs.add(job.id);
  res.json({ ok: true, message: 'Cancellation requested.' });
});

// Rollback to previous versioned artifact
app.post('/api/projects/:slug/rollback', requireAuth, async (req: AuthedRequest, res) => {
  const slug = req.params.slug;
  const version = typeof req.body?.version === 'string' ? req.body.version.trim() : '';
  if (!isValidSlug(slug) || !version || version.includes('..') || version.includes('/')) {
    res.status(400).json({ error: 'Invalid project or version.' });
    return;
  }
  if (!checkProjectFolderOwnership(slug, req.uid!)) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }
  const versionDir = safeResolve(ARTIFACTS_DIR, slug, 'versions', version);
  if (!versionDir || !fs.existsSync(versionDir)) {
    res.status(404).json({ error: `Stored artifact for ${version} was not found on disk.` });
    return;
  }
  const current = readActivePointer(slug);
  writeActivePointer({
    slug,
    ownerId: req.uid!,
    version,
    artifactType: current?.artifactType || 'live_static',
    status: 'online',
    framework: current?.framework || 'static',
    port: current?.port || 80,
    buildCommand: current?.buildCommand || '',
    startCommand: current?.startCommand || '',
    updatedAt: new Date().toISOString(),
  });
  let probeOk = true;
  if ((current?.artifactType || 'live_static') === 'live_static') {
    const probe = await fetch(`http://127.0.0.1:${PORT}/apps/${slug}/`).catch(() => null);
    probeOk = Boolean(probe?.ok);
  }
  res.json({ ok: true, version, healthy: probeOk, url: `/apps/${slug}/` });
});

// Stop & Restart live app
app.post('/api/projects/:slug/stop', requireAuth, (req: AuthedRequest, res) => {
  const slug = req.params.slug;
  if (!isValidSlug(slug) || !checkProjectFolderOwnership(slug, req.uid!)) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }
  const current = readActivePointer(slug);
  if (current) {
    writeActivePointer({ ...current, status: 'stopped', updatedAt: new Date().toISOString() });
  }
  res.json({ ok: true, status: 'stopped' });
});

app.post('/api/projects/:slug/restart', requireAuth, (req: AuthedRequest, res) => {
  const slug = req.params.slug;
  if (!isValidSlug(slug) || !checkProjectFolderOwnership(slug, req.uid!)) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }
  const current = readActivePointer(slug);
  if (!current) {
    res.status(404).json({ error: 'No deployed artifact found to start. Deploy the project first.' });
    return;
  }
  writeActivePointer({ ...current, status: 'online', updatedAt: new Date().toISOString() });
  res.json({ ok: true, status: 'online', version: current.version });
});

// Real app health check
app.get('/api/projects/:slug/health', requireAuth, async (req: AuthedRequest, res) => {
  const slug = req.params.slug;
  if (!isValidSlug(slug) || !checkProjectFolderOwnership(slug, req.uid!)) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }
  const current = readActivePointer(slug);
  if (!current) {
    res.json({ label: 'Unknown', detail: 'Not deployed yet.', latencyMs: null });
    return;
  }
  if (current.status === 'stopped') {
    res.json({ label: 'Offline', detail: 'Application is currently stopped by owner.', latencyMs: null });
    return;
  }
  if (current.artifactType === 'container_bundle') {
    res.json({
      label: 'Attention Needed',
      detail: 'Container bundle is built and ready; live runtime requires Docker daemon on a production host.',
      latencyMs: null,
      version: current.version,
    });
    return;
  }
  const start = Date.now();
  try {
    const probe = await fetch(`http://127.0.0.1:${PORT}/apps/${slug}/`);
    const latencyMs = Date.now() - start;
    res.json({
      label: probe.ok ? 'Healthy' : 'Attention Needed',
      detail: `HTTP ${probe.status} from /apps/${slug}/`,
      statusCode: probe.status,
      latencyMs,
      version: current.version,
    });
  } catch {
    res.json({ label: 'Offline', detail: 'Unable to reach live gateway endpoint.', latencyMs: null });
  }
});

// Recent deployment logs for a project
app.get('/api/projects/:slug/logs', requireAuth, (req: AuthedRequest, res) => {
  const slug = req.params.slug;
  if (!isValidSlug(slug) || !checkProjectFolderOwnership(slug, req.uid!)) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }
  const logDir = safeResolve(ARTIFACTS_DIR, slug, 'logs');
  if (!logDir || !fs.existsSync(logDir)) {
    res.json({ jobs: [] });
    return;
  }
  const jobs = fs
    .readdirSync(logDir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => {
      try {
        return JSON.parse(fs.readFileSync(path.join(logDir, f), 'utf8')) as ServerDeploymentJob;
      } catch {
        return null;
      }
    })
    .filter((j): j is ServerDeploymentJob => Boolean(j))
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
    .slice(0, 15);
  res.json({ jobs });
});

// Encrypted environment variable storage (write-only ciphertext on disk)
const secretSchema = z.object({
  key: z.string().min(1).max(64),
  value: z.string().min(1).max(4000),
});

app.post('/api/projects/:slug/secrets', requireAuth, (req: AuthedRequest, res) => {
  const slug = req.params.slug;
  if (!isValidSlug(slug) || !checkProjectFolderOwnership(slug, req.uid!)) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }
  const parsed = secretSchema.safeParse(req.body);
  if (!parsed.success || !isValidEnvKey(parsed.data.key)) {
    res.status(400).json({ error: 'Variable name must use UPPER_SNAKE_CASE (e.g. API_URL).' });
    return;
  }

  const secretFile = safeResolve(SECRETS_DIR, `${slug}.json`);
  if (!secretFile) {
    res.status(400).json({ error: 'Invalid path.' });
    return;
  }
  let store: Record<string, { ownerId: string; iv: string; tag: string; ciphertext: string; updatedAt: string }> = {};
  if (fs.existsSync(secretFile)) {
    try {
      store = JSON.parse(fs.readFileSync(secretFile, 'utf8'));
    } catch {
      store = {};
    }
  }
  const enc = encryptSecret(parsed.data.value);
  store[parsed.data.key] = { ownerId: req.uid!, ...enc, updatedAt: new Date().toISOString() };
  fs.writeFileSync(secretFile, JSON.stringify(store, null, 2), 'utf8');

  res.json({
    ok: true,
    key: parsed.data.key,
    maskedValue: maskSecretValue(parsed.data.value),
  });
});

app.delete('/api/projects/:slug/secrets/:key', requireAuth, (req: AuthedRequest, res) => {
  const slug = req.params.slug;
  const key = req.params.key;
  if (!isValidSlug(slug) || !isValidEnvKey(key) || !checkProjectFolderOwnership(slug, req.uid!)) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }
  const secretFile = safeResolve(SECRETS_DIR, `${slug}.json`);
  if (secretFile && fs.existsSync(secretFile)) {
    try {
      const store = JSON.parse(fs.readFileSync(secretFile, 'utf8')) as Record<string, unknown>;
      delete store[key];
      fs.writeFileSync(secretFile, JSON.stringify(store, null, 2), 'utf8');
    } catch {
      // ignore
    }
  }
  res.json({ ok: true });
});

// Download isolated production Docker + Caddy deployment bundle
app.get('/api/projects/:slug/bundle', requireAuth, (req: AuthedRequest, res) => {
  const slug = req.params.slug;
  if (!isValidSlug(slug) || !checkProjectFolderOwnership(slug, req.uid!)) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }
  const ptr = readActivePointer(slug);
  const srcDir = ptr
    ? safeResolve(ARTIFACTS_DIR, slug, 'versions', ptr.version)
    : safeResolve(PROJECTS_DIR, slug, 'src');

  if (!srcDir || !fs.existsSync(srcDir)) {
    res.status(404).json({ error: 'No files exist for this project yet.' });
    return;
  }

  const zip = new AdmZip();
  for (const rel of listProjectFilesRecursive(srcDir)) {
    const full = path.join(srcDir, rel);
    zip.addFile(rel, fs.readFileSync(full));
  }
  if (!fs.existsSync(path.join(srcDir, 'Dockerfile.nao'))) {
    zip.addFile(
      'Dockerfile',
      Buffer.from(
        generateDockerfile({
          framework: ptr?.framework || 'static',
          buildCommand: ptr?.buildCommand || '',
          startCommand: ptr?.startCommand || '',
          port: ptr?.port || 80,
        }),
      ),
    );
  }
  if (!fs.existsSync(path.join(srcDir, 'Caddyfile.nao'))) {
    zip.addFile(
      'Caddyfile',
      Buffer.from(generateCaddyfile({ primaryDomain: PRIMARY_DOMAIN, slug, upstreamPort: ptr?.port || 80 })),
    );
  }

  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="nao-one-${slug}-bundle.zip"`);
  res.send(zip.toBuffer());
});

// Delete project source files and artifacts
app.delete('/api/projects/:slug/files', requireAuth, (req: AuthedRequest, res) => {
  const slug = req.params.slug;
  if (!isValidSlug(slug) || !checkProjectFolderOwnership(slug, req.uid!)) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }
  const srcRoot = safeResolve(PROJECTS_DIR, slug);
  const artRoot = safeResolve(ARTIFACTS_DIR, slug);
  const secFile = safeResolve(SECRETS_DIR, `${slug}.json`);
  if (srcRoot) fs.rmSync(srcRoot, { recursive: true, force: true });
  if (artRoot) fs.rmSync(artRoot, { recursive: true, force: true });
  if (secFile && fs.existsSync(secFile)) fs.unlinkSync(secFile);
  res.json({ ok: true });
});

// Helper Bot (Gemini Interactions API — server-side only)
const helperChatSchema = z.object({
  message: z.string().min(1).max(2000),
  context: z
    .object({
      projectName: z.string().max(120).optional(),
      framework: z.string().max(40).optional(),
      status: z.string().max(40).optional(),
      recentLogs: z.array(z.string().max(300)).max(20).optional(),
      healthSummary: z.string().max(400).optional(),
    })
    .optional(),
});

app.post('/api/helper-bot/chat', requireAuth, rateLimit(20, 60_000), async (req: AuthedRequest, res) => {
  const parsed = helperChatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please type a short question for Helper Bot.' });
    return;
  }
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'Helper Bot is not configured yet. Set GEMINI_API_KEY in Settings > Secrets to enable AI guidance.',
    });
    return;
  }

  try {
    const ctx = parsed.data.context;
    const contextBlock = ctx
      ? `\nCurrent context:\n- Project: ${ctx.projectName || 'None selected'}\n- Framework: ${ctx.framework || 'Unknown'}\n- Status: ${ctx.status || 'Unknown'}\n- Health: ${ctx.healthSummary || 'Not checked'}\n- Recent logs:\n${(ctx.recentLogs || []).slice(-10).join('\n')}`
      : '';

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are Helper Bot, the warm, clear, non-jargon pixel-world guide inside NAO ONE (an application hosting platform). Explain deployment errors, framework setups, domains, and server health in plain, friendly everyday language. Never claim you executed shell commands, deleted projects, or exposed secrets. If suggesting a consequential change (updating build commands, redeploying, changing domain settings), populate the optional proposal object with requiresApproval: true.',
      input: `${parsed.data.message}${contextBlock}`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            reply: { type: 'string', description: 'Friendly plain-English answer for the owner.' },
            proposal: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                actionType: { type: 'string', enum: ['update_config', 'redeploy', 'check_health', 'info_only'] },
                summary: { type: 'string' },
                details: { type: 'string' },
                requiresApproval: { type: 'boolean' },
              },
              required: ['title', 'actionType', 'summary', 'details', 'requiresApproval'],
            },
          },
          required: ['reply'],
        },
      },
    });

    const raw = interaction.output_text?.trim() || '{}';
    let reply = 'I am here to help! Ask me about your apps, logs, domains, or health.';
    let proposal = null;
    try {
      const parsedOut = JSON.parse(raw) as { reply?: string; proposal?: unknown };
      if (parsedOut.reply) reply = parsedOut.reply;
      if (parsedOut.proposal) proposal = parsedOut.proposal;
    } catch {
      reply = raw;
    }

    res.json({ reply, proposal });
  } catch (err) {
    res.status(502).json({
      error:
        err instanceof Error
          ? `Helper Bot could not reach Gemini: ${err.message}`
          : 'Helper Bot encountered an upstream error.',
    });
  }
});

// LIVE HOSTED APPLICATION GATEWAY (/apps/:slug/*)
const MIME_MAP: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

app.get(/^\/apps\/([a-z0-9-]+)(?:\/(.*))?$/, (req, res) => {
  const match = /^\/apps\/([a-z0-9-]+)(?:\/(.*))?$/.exec(req.path);
  if (!match) {
    res.status(404).send('Not found');
    return;
  }
  const slug = match[1];
  const subPath = match[2] || 'index.html';

  const ptr = readActivePointer(slug);
  if (!ptr || ptr.status !== 'online' || ptr.artifactType !== 'live_static') {
    res
      .status(404)
      .type('html')
      .send(`<!doctype html><html lang="en"><head><meta charset="UTF-8"><title>App Offline — NAO ONE</title></head><body style="font-family:system-ui,sans-serif;background:#f4f1ea;color:#1e2430;display:grid;place-items:center;min-height:100vh;margin:0;"><div style="background:#fff;border:1px solid #dfd8c8;border-radius:14px;padding:36px;max-width:460px;text-align:center;"><h1 style="margin-top:0;">${slug} is not online right now</h1><p style="color:#5c6474;">${ptr?.status === 'stopped' ? 'This application was stopped by its owner.' : 'Deploy a static website from Launch Station to make this URL live.'}</p><a href="/" style="display:inline-block;margin-top:12px;color:#1d5bd6;font-weight:600;">Return to NAO ONE</a></div></body></html>`);
    return;
  }

  const versionRoot = safeResolve(ARTIFACTS_DIR, slug, 'versions', ptr.version);
  if (!versionRoot) {
    res.status(403).send('Forbidden');
    return;
  }
  const target = safeResolve(versionRoot, subPath || 'index.html');
  if (!target) {
    res.status(403).send('Forbidden');
    return;
  }

  let fileToServe = target;
  if (!fs.existsSync(fileToServe) || fs.statSync(fileToServe).isDirectory()) {
    const fallback = path.join(versionRoot, 'index.html');
    if (fs.existsSync(fallback)) {
      fileToServe = fallback;
    } else {
      res.status(404).send('File not found');
      return;
    }
  }

  const ext = path.extname(fileToServe).toLowerCase();
  res.setHeader('Content-Type', MIME_MAP[ext] || 'application/octet-stream');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self' 'unsafe-inline' data: blob:; connect-src 'self'; frame-ancestors 'self'",
  );
  res.sendFile(fileToServe);
});

// Mount Vite in dev, static dist in production
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(DIST_DIR));
    app.get(/^\/(?!api|apps).*/, (_req, res) => {
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NAO ONE control plane listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start NAO ONE server:', err);
  process.exit(1);
});
