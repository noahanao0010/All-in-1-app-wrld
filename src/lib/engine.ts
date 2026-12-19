import type {
  FrameworkDetectionResult,
  ProjectFramework,
  ProjectStatus,
} from './types';

export const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const ENV_KEY_REGEX = /^[A-Z_][A-Z0-9_]*$/;

export function generateSlug(input: string): string {
  const cleaned = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned.length >= 2 ? cleaned : `app-${cleaned || 'project'}`;
}

export function isValidSlug(slug: string): boolean {
  return slug.length >= 2 && slug.length <= 48 && SLUG_REGEX.test(slug);
}

export function isValidEnvKey(key: string): boolean {
  return key.length >= 1 && key.length <= 64 && ENV_KEY_REGEX.test(key);
}

export function validateZipEntryPath(entryName: string): {
  safe: boolean;
  normalized: string;
  reason?: string;
} {
  if (!entryName || entryName.includes('\0')) {
    return { safe: false, normalized: '', reason: 'Null byte or empty path' };
  }
  const slashNormalized = entryName.replace(/\\/g, '/');
  if (slashNormalized.startsWith('/') || /^[a-zA-Z]:/.test(slashNormalized)) {
    return { safe: false, normalized: '', reason: 'Absolute path blocked' };
  }
  const parts = slashNormalized.split('/').filter((p) => p.length > 0 && p !== '.');
  if (parts.some((p) => p === '..')) {
    return { safe: false, normalized: '', reason: 'Parent directory traversal blocked' };
  }
  const normalized = parts.join('/');
  if (!normalized) {
    return { safe: true, normalized: '' };
  }
  return { safe: true, normalized };
}

export function parseGitHubUrl(rawUrl: string): {
  valid: boolean;
  owner?: string;
  repo?: string;
  canonicalUrl?: string;
  reason?: string;
} {
  try {
    const trimmed = rawUrl.trim();
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return { valid: false, reason: 'Only HTTPS GitHub URLs are permitted.' };
    }
    if (parsed.hostname !== 'github.com' && parsed.hostname !== 'www.github.com') {
      return { valid: false, reason: 'Only github.com repositories are supported.' };
    }
    const segments = parsed.pathname
      .replace(/\.git$/i, '')
      .split('/')
      .filter(Boolean);
    if (segments.length < 2) {
      return { valid: false, reason: 'Include both owner and repository name (e.g. https://github.com/owner/repo).' };
    }
    const [owner, repo] = segments;
    if (!/^[a-zA-Z0-9._-]+$/.test(owner) || !/^[a-zA-Z0-9._-]+$/.test(repo)) {
      return { valid: false, reason: 'Repository path contains unsupported characters.' };
    }
    return {
      valid: true,
      owner,
      repo,
      canonicalUrl: `https://github.com/${owner}/${repo}`,
    };
  } catch {
    return { valid: false, reason: 'Please enter a valid GitHub repository URL.' };
  }
}

export interface InspectableManifestInput {
  fileNames: string[];
  packageJsonContent?: string | null;
  requirementsTxtContent?: string | null;
  pyprojectTomlContent?: string | null;
}

export function detectFramework(input: InspectableManifestInput): FrameworkDetectionResult {
  const lowerFiles = input.fileNames.map((f) => f.toLowerCase());
  const detectedFiles: string[] = [];
  const warnings: string[] = [];

  const hasFile = (name: string) =>
    lowerFiles.some((f) => f === name || f.endsWith(`/${name}`));

  const hasDockerfile = hasFile('dockerfile');
  if (hasDockerfile) detectedFiles.push('Dockerfile');
  if (hasFile('package.json')) detectedFiles.push('package.json');
  if (hasFile('requirements.txt')) detectedFiles.push('requirements.txt');
  if (hasFile('pyproject.toml')) detectedFiles.push('pyproject.toml');
  if (hasFile('index.html')) detectedFiles.push('index.html');

  // Inspect package.json if present
  if (hasFile('package.json') && input.packageJsonContent) {
    try {
      const pkg = JSON.parse(input.packageJsonContent) as {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
        scripts?: Record<string, string>;
        engines?: { node?: string };
      };
      const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
      const scripts = pkg.scripts || {};
      const nodeVersion = pkg.engines?.node || '20-alpine';

      if (deps.next) {
        return {
          framework: 'nextjs',
          label: 'Next.js Web App',
          plainExplanation: 'Full-stack React framework. Builds cleanly into an isolated container with server-side rendering.',
          buildCommand: scripts.build ? 'npm run build' : 'npx next build',
          startCommand: scripts.start ? 'npm run start' : 'npx next start',
          runtimeVersion: `Node ${nodeVersion}`,
          port: 3000,
          artifactType: 'container_bundle',
          hasDockerfile,
          detectedFiles,
          warnings: hasDockerfile ? warnings : ['No Dockerfile found — NAO ONE will generate an isolated container recipe.'],
        };
      }
      if (deps.express || deps.fastify || deps['@nestjs/core']) {
        const fw: ProjectFramework = deps.express ? 'express' : 'nodejs';
        return {
          framework: fw,
          label: deps.express ? 'Express API / Server' : 'Node.js Server',
          plainExplanation: 'Backend JavaScript service. Runs inside an isolated Node.js container on your server.',
          buildCommand: scripts.build ? 'npm run build' : 'npm install --omit=dev',
          startCommand: scripts.start ? 'npm run start' : 'node index.js',
          runtimeVersion: `Node ${nodeVersion}`,
          port: 3000,
          artifactType: 'container_bundle',
          hasDockerfile,
          detectedFiles,
          warnings,
        };
      }
      if (deps.vite || (deps.react && scripts.build?.includes('vite'))) {
        return {
          framework: 'vite',
          label: 'React + Vite App',
          plainExplanation: 'Fast modern web app. Needs a build step to produce static files for hosting.',
          buildCommand: scripts.build ? 'npm run build' : 'npx vite build',
          startCommand: 'npx serve -s dist -l 8080',
          runtimeVersion: `Node ${nodeVersion}`,
          port: 8080,
          artifactType: 'container_bundle',
          hasDockerfile,
          detectedFiles,
          warnings: ['Source project includes build dependencies — generated Docker bundle builds it safely off-host.'],
        };
      }
      if (deps.react) {
        return {
          framework: 'react',
          label: 'React Application',
          plainExplanation: 'Interactive frontend application powered by React.',
          buildCommand: scripts.build ? 'npm run build' : 'npm run build',
          startCommand: scripts.start ? 'npm run start' : 'npx serve -s build -l 8080',
          runtimeVersion: `Node ${nodeVersion}`,
          port: 8080,
          artifactType: 'container_bundle',
          hasDockerfile,
          detectedFiles,
          warnings,
        };
      }
      return {
        framework: 'nodejs',
        label: 'Node.js Project',
        plainExplanation: 'JavaScript application configured via package.json.',
        buildCommand: scripts.build ? 'npm run build' : 'npm install --omit=dev',
        startCommand: scripts.start ? 'npm run start' : 'node index.js',
        runtimeVersion: `Node ${nodeVersion}`,
        port: 3000,
        artifactType: 'container_bundle',
        hasDockerfile,
        detectedFiles,
        warnings,
      };
    } catch {
      warnings.push('package.json could not be parsed cleanly. Please verify build commands manually.');
    }
  }

  // Inspect Python manifests
  if (hasFile('requirements.txt') || hasFile('pyproject.toml')) {
    const combined = `${input.requirementsTxtContent || ''}\n${input.pyprojectTomlContent || ''}`.toLowerCase();
    if (combined.includes('fastapi') || combined.includes('uvicorn')) {
      return {
        framework: 'fastapi',
        label: 'Python FastAPI',
        plainExplanation: 'Modern Python web API. Packaged into a lightweight isolated Python container.',
        buildCommand: 'pip install --no-cache-dir -r requirements.txt',
        startCommand: 'uvicorn main:app --host 0.0.0.0 --port 8000',
        runtimeVersion: 'Python 3.12',
        port: 8000,
        artifactType: 'container_bundle',
        hasDockerfile,
        detectedFiles,
        warnings,
      };
    }
    if (combined.includes('flask') || combined.includes('gunicorn')) {
      return {
        framework: 'flask',
        label: 'Python Flask',
        plainExplanation: 'Classic Python web service ready for isolated container deployment.',
        buildCommand: 'pip install --no-cache-dir -r requirements.txt',
        startCommand: 'gunicorn --bind 0.0.0.0:5000 app:app',
        runtimeVersion: 'Python 3.12',
        port: 5000,
        artifactType: 'container_bundle',
        hasDockerfile,
        detectedFiles,
        warnings,
      };
    }
  }

  // Static website (can deploy & serve LIVE right away!)
  if (hasFile('index.html') || lowerFiles.some((f) => f.endsWith('.html'))) {
    return {
      framework: 'static',
      label: 'Static Website (HTML / CSS / JS)',
      plainExplanation: 'Ready to publish right away! Serves immediately through NAO ONE with zero build wait.',
      buildCommand: 'Copy & verify static assets',
      startCommand: 'Serve via NAO ONE static gateway',
      runtimeVersion: 'Static HTML5',
      port: 80,
      artifactType: 'live_static',
      hasDockerfile,
      detectedFiles,
      warnings: [],
    };
  }

  return {
    framework: 'custom',
    label: 'Custom Project',
    plainExplanation: 'Could not auto-detect a framework. Review and customize build settings before publishing.',
    buildCommand: '',
    startCommand: '',
    runtimeVersion: 'Custom Container',
    port: 3000,
    artifactType: 'container_bundle',
    hasDockerfile,
    detectedFiles,
    warnings: ['No index.html, package.json, or Python manifest detected. Provide build and start commands manually.'],
  };
}

export function generateDockerfile(params: {
  framework: ProjectFramework;
  buildCommand: string;
  startCommand: string;
  port: number;
}): string {
  if (params.framework === 'static') {
    return `# Generated by NAO ONE — Isolated Static Hosting
FROM nginx:1.27-alpine
RUN addgroup -S appgroup && adduser -S appuser -G appgroup
COPY . /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
`;
  }
  if (params.framework === 'fastapi' || params.framework === 'flask') {
    return `# Generated by NAO ONE — Isolated Python Runtime
FROM python:3.12-slim
WORKDIR /app
RUN useradd --create-home --shell /bin/bash appuser
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
USER appuser
EXPOSE ${params.port}
CMD ["sh", "-c", "${params.startCommand.replace(/"/g, '\\"')}"]
`;
  }
  return `# Generated by NAO ONE — Isolated Node.js Runtime
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci || npm install
COPY . .
RUN ${params.buildCommand || 'npm run build'}

FROM node:20-alpine
WORKDIR /app
RUN addgroup -S appgroup && adduser -S appuser -G appgroup
COPY --from=builder /app ./
USER appuser
EXPOSE ${params.port}
CMD ["sh", "-c", "${(params.startCommand || 'npm start').replace(/"/g, '\\"')}"]
`;
}

export function generateCaddyfile(params: {
  primaryDomain: string;
  slug: string;
  upstreamPort: number;
}): string {
  return `# Generated by NAO ONE Domain Router
${params.slug}.${params.primaryDomain} {
  encode zstd gzip
  reverse_proxy nao-app-${params.slug}:${params.upstreamPort}
  header {
    X-Content-Type-Options nosniff
    Referrer-Policy strict-origin-when-cross-origin
    -Server
  }
}
`;
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || Number.isNaN(bytes)) return 'N/A';
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export function formatUptime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0m';
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m ${Math.floor(seconds % 60)}s`;
}

export function getStatusLabel(status: ProjectStatus): {
  label: string;
  tone: 'emerald' | 'blue' | 'red' | 'amber' | 'slate';
} {
  switch (status) {
    case 'online':
      return { label: 'Online', tone: 'emerald' };
    case 'building':
      return { label: 'Building', tone: 'blue' };
    case 'failed':
      return { label: 'Failed', tone: 'red' };
    case 'stopped':
      return { label: 'Stopped', tone: 'amber' };
    case 'archived':
      return { label: 'Archived', tone: 'slate' };
    default:
      return { label: 'Draft', tone: 'slate' };
  }
}

export function nextPatchVersion(currentVersion: string): string {
  const match = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(currentVersion.trim());
  if (!match) return 'v1.0.1';
  const [, major, minor, patch] = match;
  return `v${major}.${minor}.${Number(patch) + 1}`;
}

export interface StarterTemplate {
  id: string;
  name: string;
  category: 'website' | 'portfolio' | 'game' | 'tool';
  description: string;
  html: string;
  css: string;
  js: string;
}

export const STARTER_TEMPLATES: StarterTemplate[] = [
  {
    id: 'meadow-portfolio',
    name: 'Creator Portfolio',
    category: 'portfolio',
    description: 'Clean responsive personal site with projects grid and contact section.',
    html: `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>My Portfolio — Hosted on NAO ONE</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <main class="shell">
    <header class="hero">
      <p class="eyebrow">Hosted on NAO ONE</p>
      <h1>Hello, I build thoughtful things for the web.</h1>
      <p class="lead">Independent developer, designer, and digital tinkerer. Welcome to my corner of the internet.</p>
      <a class="btn" href="#projects">Browse Projects</a>
    </header>
    <section id="projects" class="grid">
      <article class="card">
        <h2>Project One</h2>
        <p>A crisp web utility crafted to solve an everyday creative problem.</p>
      </article>
      <article class="card">
        <h2>Project Two</h2>
        <p>An interactive experiment exploring motion, sound, and playful design.</p>
      </article>
      <article class="card">
        <h2>Project Three</h2>
        <p>A calm digital notebook for organizing sketches and notes.</p>
      </article>
    </section>
  </main>
  <script src="app.js"></script>
</body>
</html>`,
    css: `:root { --bg: #f4f1ea; --card: #fff; --ink: #1e2430; --muted: #5c6474; --accent: #257a4b; }
* { box-sizing: border-box; }
body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: var(--bg); color: var(--ink); line-height: 1.6; }
.shell { max-width: 960px; margin: 0 auto; padding: 64px 24px; }
.eyebrow { text-transform: uppercase; letter-spacing: .08em; font-size: 12px; color: var(--accent); font-weight: 700; }
h1 { font-size: clamp(2rem, 5vw, 3.25rem); line-height: 1.1; margin: 12px 0; max-width: 18ch; }
.lead { color: var(--muted); max-width: 56ch; font-size: 1.125rem; }
.btn { display: inline-block; margin-top: 20px; padding: 12px 22px; background: var(--accent); color: #fff; text-decoration: none; border-radius: 10px; font-weight: 600; }
.grid { display: grid; gap: 18px; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); margin-top: 56px; }
.card { background: var(--card); border: 1px solid #dfd8c8; border-radius: 14px; padding: 24px; }
.card h2 { margin-top: 0; font-size: 1.2rem; }
.card p { color: var(--muted); margin-bottom: 0; }`,
    js: `console.log("Portfolio loaded from NAO ONE static gateway.");`,
  },
  {
    id: 'pixel-clicker',
    name: 'Coin Meadow Mini-Game',
    category: 'game',
    description: 'Playable retro browser clicker game with local high-score saving.',
    html: `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Coin Meadow — NAO ONE</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <main class="wrap">
    <h1>Coin Meadow</h1>
    <p class="sub">Collect sun-coins and upgrade your meadow cottages.</p>
    <div class="stat" id="coins">0 coins</div>
    <button id="harvest" class="btn">Harvest Coin (+1)</button>
    <button id="upgrade" class="btn secondary">Build Windmill (Cost: 10)</button>
    <p id="rate" class="rate">Auto harvest: 0 / sec</p>
  </main>
  <script src="app.js"></script>
</body>
</html>`,
    css: `body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #e8f3eb; color: #1e2430; font-family: system-ui, sans-serif; }
.wrap { text-align: center; background: #fff; border: 2px solid #257a4b; border-radius: 16px; padding: 40px 32px; width: min(92vw, 420px); box-shadow: 0 6px 0 #257a4b; }
h1 { margin: 0; }
.sub { color: #5c6474; margin-bottom: 24px; }
.stat { font-size: 2.2rem; font-weight: 800; margin: 16px 0; font-variant-numeric: tabular-nums; }
.btn { display: block; width: 100%; padding: 14px; margin: 10px 0; font-size: 1rem; font-weight: 700; background: #257a4b; color: #fff; border: none; border-radius: 10px; cursor: pointer; }
.btn.secondary { background: #1d5bd6; }
.rate { font-size: 0.9rem; color: #5c6474; margin-top: 16px; }`,
    js: `let coins = Number(localStorage.getItem('cm_coins') || 0);
let rate = Number(localStorage.getItem('cm_rate') || 0);
const coinsEl = document.getElementById('coins');
const rateEl = document.getElementById('rate');
const upgradeEl = document.getElementById('upgrade');
function render() {
  const cost = 10 + rate * 15;
  coinsEl.textContent = coins + ' coins';
  rateEl.textContent = 'Auto harvest: ' + rate + ' / sec';
  upgradeEl.textContent = 'Build Windmill (Cost: ' + cost + ')';
  localStorage.setItem('cm_coins', String(coins));
  localStorage.setItem('cm_rate', String(rate));
}
document.getElementById('harvest').onclick = () => { coins += 1; render(); };
upgradeEl.onclick = () => { const cost = 10 + rate * 15; if (coins >= cost) { coins -= cost; rate += 1; render(); } };
setInterval(() => { if (rate > 0) { coins += rate; render(); } }, 1000);
render();`,
  },
  {
    id: 'launch-landing',
    name: 'Product Launch Page',
    category: 'website',
    description: 'Single-page product announcement with feature overview and signup note.',
    html: `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Launch Page — NAO ONE</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <main class="container">
    <h1>Something calm and useful is arriving soon.</h1>
    <p>Published effortlessly with NAO ONE Launch Station. Replace this copy anytime from your project workspace.</p>
    <div class="features">
      <div><strong>Fast</strong><span>Zero-bloat static delivery.</span></div>
      <div><strong>Simple</strong><span>One click to update and rollback.</span></div>
      <div><strong>Yours</strong><span>Hosted under your own digital home.</span></div>
    </div>
  </main>
</body>
</html>`,
    css: `body { margin: 0; font-family: system-ui, sans-serif; background: #162032; color: #f8fafc; display: grid; place-items: center; min-height: 100vh; }
.container { max-width: 680px; padding: 48px 24px; text-align: center; }
h1 { font-size: clamp(2.1rem, 5vw, 3.3rem); line-height: 1.1; }
p { color: #cbd5e1; font-size: 1.1rem; line-height: 1.6; }
.features { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 16px; margin-top: 40px; }
.features div { background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.12); padding: 18px; border-radius: 12px; }
.features strong { display: block; margin-bottom: 4px; color: #67e8f9; }
.features span { font-size: 0.9rem; color: #cbd5e1; }`,
    js: ``,
  },
];
