import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateSlug,
  isValidSlug,
  isValidEnvKey,
  validateZipEntryPath,
  parseGitHubUrl,
  detectFramework,
  formatBytes,
  formatUptime,
  nextPatchVersion,
  generateDockerfile,
  generateCaddyfile,
} from './engine';

test('generateSlug produces valid URL-safe slugs', () => {
  assert.equal(generateSlug('My Awesome App!'), 'my-awesome-app');
  assert.equal(generateSlug('  Jivanta   Studio 2026  '), 'jivanta-studio-2026');
  assert.equal(generateSlug('X'), 'app-x');
  assert.equal(isValidSlug('jivanta-app'), true);
  assert.equal(isValidSlug('../etc/passwd'), false);
  assert.equal(isValidSlug('UPPERCASE'), false);
});

test('isValidEnvKey enforces uppercase POSIX env var naming', () => {
  assert.equal(isValidEnvKey('API_KEY_1'), true);
  assert.equal(isValidEnvKey('_INTERNAL'), true);
  assert.equal(isValidEnvKey('bad-key'), false);
  assert.equal(isValidEnvKey('123INVALID'), false);
});

test('validateZipEntryPath blocks path traversal and absolute paths', () => {
  assert.equal(validateZipEntryPath('src/index.html').safe, true);
  assert.equal(validateZipEntryPath('../secret.env').safe, false);
  assert.equal(validateZipEntryPath('nested/../../escape.js').safe, false);
  assert.equal(validateZipEntryPath('/etc/passwd').safe, false);
  assert.equal(validateZipEntryPath('C:\\Windows\\system32').safe, false);
  assert.equal(validateZipEntryPath('file\0.txt').safe, false);
});

test('parseGitHubUrl enforces HTTPS github.com SSRF allowlist', () => {
  const ok = parseGitHubUrl('https://github.com/nao-one/pixel-site.git');
  assert.equal(ok.valid, true);
  assert.equal(ok.owner, 'nao-one');
  assert.equal(ok.repo, 'pixel-site');

  assert.equal(parseGitHubUrl('http://github.com/a/b').valid, false);
  assert.equal(parseGitHubUrl('http://127.0.0.1:3000/admin').valid, false);
  assert.equal(parseGitHubUrl('http://169.254.169.254/latest/meta-data').valid, false);
  assert.equal(parseGitHubUrl('https://evil.example.com/a/b').valid, false);
});

test('detectFramework recognizes static, Vite, Next.js, Express, FastAPI, and Flask', () => {
  const staticSite = detectFramework({ fileNames: ['index.html', 'style.css'] });
  assert.equal(staticSite.framework, 'static');
  assert.equal(staticSite.artifactType, 'live_static');

  const viteApp = detectFramework({
    fileNames: ['package.json', 'index.html'],
    packageJsonContent: JSON.stringify({
      dependencies: { react: '^19.0.0' },
      devDependencies: { vite: '^6.0.0' },
      scripts: { build: 'vite build' },
    }),
  });
  assert.equal(viteApp.framework, 'vite');
  assert.equal(viteApp.artifactType, 'container_bundle');

  const nextApp = detectFramework({
    fileNames: ['package.json'],
    packageJsonContent: JSON.stringify({
      dependencies: { next: '^15.0.0', react: '^19.0.0' },
      scripts: { build: 'next build', start: 'next start' },
    }),
  });
  assert.equal(nextApp.framework, 'nextjs');

  const expressApi = detectFramework({
    fileNames: ['package.json'],
    packageJsonContent: JSON.stringify({
      dependencies: { express: '^4.21.0' },
      scripts: { start: 'node server.js' },
    }),
  });
  assert.equal(expressApi.framework, 'express');

  const fastapi = detectFramework({
    fileNames: ['requirements.txt', 'main.py'],
    requirementsTxtContent: 'fastapi==0.115.0\nuvicorn==0.30.0',
  });
  assert.equal(fastapi.framework, 'fastapi');

  const flask = detectFramework({
    fileNames: ['requirements.txt', 'app.py'],
    requirementsTxtContent: 'Flask==3.0.3\ngunicorn==22.0.0',
  });
  assert.equal(flask.framework, 'flask');
});

test('version bumping and formatting helpers behave predictably', () => {
  assert.equal(nextPatchVersion('v1.0.0'), 'v1.0.1');
  assert.equal(nextPatchVersion('v2.3.9'), 'v2.3.10');
  assert.equal(formatBytes(1024), '1.0 KB');
  assert.equal(formatUptime(90061), '1d 1h 1m');
});

test('Dockerfile and Caddyfile generators produce non-root isolated recipes', () => {
  const df = generateDockerfile({
    framework: 'nextjs',
    buildCommand: 'npm run build',
    startCommand: 'npm start',
    port: 3000,
  });
  assert.match(df, /USER appuser/);
  assert.match(df, /EXPOSE 3000/);

  const caddy = generateCaddyfile({
    primaryDomain: 'nao.one',
    slug: 'jivanta',
    upstreamPort: 3000,
  });
  assert.match(caddy, /jivanta\.nao\.one/);
  assert.match(caddy, /X-Content-Type-Options nosniff/);
});
