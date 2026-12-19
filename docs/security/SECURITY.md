# NAO ONE — Security Architecture & Safeguards

## Implemented Safeguards
1. **Authentication & Authorization**: Every mutating and private `/api/*` endpoint verifies Firebase ID tokens cryptographically via `firebase-admin/auth` (`verifyIdToken`). Firestore collections enforce strict owner isolation (`ownerId == request.auth.uid`) and verified email checks for writes.
2. **ZIP Archive Safety**: `multer` caps uploads at 15 MB. Every archive entry is validated by `validateZipEntryPath()` against null bytes, absolute paths, drive letters, and `..` directory traversal, with caps of 200 files and 25 MB uncompressed.
3. **SSRF Protection**: GitHub repository inspection strictly allows `https://github.com/<owner>/<repo>` URLs and queries only `https://api.github.com`.
4. **No Untrusted Code Execution on Host**: Uploaded projects are inspected statically and packaged as versioned static assets or non-root Docker recipes—never executed directly on the NAO ONE host process.
5. **Encrypted Secrets at Rest**: Project environment variables are encrypted server-side using AES-256-GCM with unique 12-byte IVs and authentication tags; plaintext values are never returned to the browser or written to Firestore.
6. **Sandboxed Hosted Apps**: Static sites served from `/apps/:slug/` enforce strict path confinement (`path.resolve` + trailing `path.sep`), `X-Content-Type-Options: nosniff`, and a restrictive `Content-Security-Policy`.
7. **Server-Side AI Proxy**: `GEMINI_API_KEY` stays strictly in `process.env` on the Express server. Helper Bot proposals never auto-execute destructive actions.
8. **Append-Only Audit Trail**: All owner actions log to `/auditLogs`, where client updates and deletes are denied by `firestore.rules`.

## Production Recommendations Before Public Multi-User Hosting
- Run hosted workloads in isolated rootless Docker/Firecracker/gVisor containers with CPU/RAM/network egress limits.
- Set a strong 32+ character `NAO_ENCRYPTION_KEY` from a secret manager (do not rely on the ephemeral in-memory dev fallback).
- Enable HTTPS everywhere via Caddy/Traefik ACME automation and review `firestore.rules` regularly.
