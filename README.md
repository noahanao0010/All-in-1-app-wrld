# NAO ONE — Pixel World V1

**Your Digital Playground.** One cozy, 16-bit digital home where you can organize, inspect, deploy, route, and monitor independent software projects—without touching Linux commands or Docker internals.

## What Works Live Right Now

- **Authentication & Owner Isolation**: Google Sign-In via Firebase Authentication with strict zero-trust Firestore rules (`firestore.rules`) and cryptographic ID token verification (`verifyIdToken`) on every backend API route.
- **Home — My Digital World**: Live project counts, clickable pixel-art village district buildings, recently updated/opened apps, failed deployment alerts, and real OS server health snapshot.
- **My Apps**: Full CRUD management with search, sorting, status filtering (`All`, `Online`, `Building`, `Failed`, `Draft`, `Favorites`, `Archived`), favorites, stop/start, archive, and confirmed deletion.
- **Workshop — Add New Project**:
  - 3 built-in starter templates (Creator Portfolio, Coin Meadow Mini-Game, Product Launch Page)
  - Inline static HTML/CSS editor
  - Safe `.zip` upload inspection (15 MB cap, zip-slip path-traversal protection, 200-file / 25 MB uncompressed caps)
  - Public HTTPS GitHub repository inspection (SSRF-safe allowlist to `api.github.com`)
  - Automatic framework detection (`static`, `react`, `vite`, `nextjs`, `nodejs`, `express`, `fastapi`, `flask`)
- **Launch Station — Deployment Engine**: Real asynchronous 8-stage job pipeline with timestamped logs, duplicate-job guard, safe cancellation, real live HTTP health probes, versioned immutable artifacts, live static hosting at `/apps/<slug>/`, and one-click rollback to earlier releases.
- **Project Workspace**: Dedicated tabs for Overview, Deployment History & Rollback, Server Logs, Write-Only Encrypted Environment Secrets (AES-256-GCM at rest), Domain/Caddyfile Routing, and Advanced Config.
- **Observatory**: Live CPU, memory, disk, load average, uptime, sampled history chart (`recharts`), and live per-app HTTP health checks.
- **Helper Bot**: Gemini-powered operations guide (`gemini-helium` via `@google/genai` Interactions API on the server) with project/log/health context and human-approval cards before consequential suggestions.
- **Production Infrastructure Blueprints**: Downloadable per-project isolated Docker + Caddy bundles plus `prisma/schema.prisma`, `infrastructure/docker-compose.yml`, and `infrastructure/Caddyfile` for self-hosted VPS deployments.

## Quick Local Run

```bash
npm install
cp .env.example .env
# Set GEMINI_API_KEY and NAO_ENCRYPTION_KEY in .env
npm run dev
```

Open `http://localhost:3000`.

## Testing & Verification

```bash
npm test         # Pure logic, slug, ZIP traversal, SSRF, and framework detection unit tests
npm run lint     # TypeScript strict type-check
npm run build    # Production Vite frontend build
```

## Database Note

Cloud SQL Developer Edition hit the project quota limit (maximum 2 instances per project) during setup, so this live runtime persists all control-plane records in **Firebase Firestore** (`ai-studio-e2bb221d-5e59-413f-a8a8-289993726dca`). A normalized PostgreSQL blueprint (`prisma/schema.prisma`) is included for independent self-hosted VPS deployments.

## API Documentation

Inspect the live OpenAPI 3.1 contract at `/api/openapi.json` once the server is running.
