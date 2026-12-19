# NAO ONE — Feature Status & Audit Matrix

| Feature | Status | Evidence / Notes |
| --- | --- | --- |
| Google Sign-In & Session Gate | IMPLEMENTED | Firebase Auth (`signInWithPopup`) + `requireAuth` cryptographic `verifyIdToken` middleware |
| Owner-Isolated Firestore Persistence | IMPLEMENTED | `firebase-blueprint.json` + hardened `firestore.rules` (all 6 collections) |
| Home — Pixel World Dashboard | IMPLEMENTED | Real Firestore project counts, village cottages, live OS health snapshot |
| My Apps Manager | IMPLEMENTED | Search, sort, status filter, favorites, stop/start, archive, confirmed delete |
| Workshop — Templates & Static Editor | IMPLEMENTED | Writes real files to `.nao-data/projects/<slug>/src` |
| Workshop — ZIP Upload Inspection | IMPLEMENTED | `multer` 15 MB limit + `adm-zip` zip-slip traversal check + framework detection |
| Workshop — GitHub Import Inspection | IMPLEMENTED | SSRF-safe `https://github.com/` allowlist fetching metadata/tree from `api.github.com` |
| Launch Station — 8-Stage Deployment | IMPLEMENTED | Async job queue, duplicate guard, live logs, cancel, real HTTP probe |
| Live Static App Hosting | IMPLEMENTED | Served directly at `/apps/:slug/` with sandbox CSP headers |
| Version Rollback | IMPLEMENTED | Atomic `active.json` pointer switch + live health re-probe |
| Encrypted Env Secrets | IMPLEMENTED | Server-side AES-256-GCM ciphertext store; write-only UI previews |
| Observatory — System Health | IMPLEMENTED | Real Node `os` CPU/RAM/load/uptime + `fs.statfsSync` disk + Recharts history |
| Helper Bot — AI Operations Assistant | IMPLEMENTED | Server-side `@google/genai` `ai.interactions.create` (`gemini-helium`) + approval cards |
| Full Docker Container Runtime Execution | REQUIRES EXTERNAL SETUP | No Docker daemon in sandbox; generates downloadable non-root `Dockerfile` & `Caddyfile` bundles |
| Wildcard `*.nao.one` DNS & ACME TLS | REQUIRES EXTERNAL SETUP | Requires owner DNS records & VPS hosting; `infrastructure/Caddyfile` provided |
| PostgreSQL + Prisma Runtime | REQUIRES EXTERNAL SETUP | Cloud SQL Developer Edition quota reached (max 2 apps/project); live app uses Firestore; `prisma/schema.prisma` provided for VPS hosting |
