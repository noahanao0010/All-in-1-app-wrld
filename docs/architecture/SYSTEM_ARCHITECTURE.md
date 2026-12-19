# NAO ONE — System & Domain Architecture

## Control Plane vs Workload Plane

```mermaid
flowchart TD
  Browser[Owner Browser — React / Pixel World UI] -->|HTTPS + Firebase ID Token| API[Express Control Plane API]
  Browser -->|Firebase Auth / SDK| Firestore[(Firestore DB — Owner Isolated)]
  API -->|verifyIdToken| Auth[Firebase Auth JWKS]
  API -->|AES-256-GCM| Secrets[.nao-data/secrets]
  API -->|Safe Extraction & Detection|Src[.nao-data/projects]
  API -->|8-Stage Async Jobs| Artifacts[.nao-data/artifacts]
  API -->|Server-Side Only| Gemini[Gemini Interactions API]
  Browser -->|GET /apps/:slug/| Gateway[Sandboxed Static Hosting Gateway]
  Gateway --> Artifacts
```

## Deployment Lifecycle Sequence

```mermaid
sequenceDiagram
  participant U as Owner UI
  participant A as Control Plane API
  participant J as Async Worker
  participant F as Artifact Store
  participant G as Static Gateway

  U->>A: POST /api/projects/:slug/deploy
  A-->>U: 202 Accepted (jobId)
  J->>J: 1. Project received & check files
  J->>F: 2. Prepare versioned directory
  J->>F: 3. Copy static files + generate Dockerfile & Caddyfile
  J->>J: 4. Validate entrypoint & security hygiene
  J->>F: 5. Update active.json pointer atomically
  J->>G: 6. Probe HTTP /apps/:slug/
  G-->>J: 200 OK
  J-->>U: 7. Status: online (polled via GET /api/deployments/:jobId)
```

## Self-Hosted Production Target (`*.nao.one`)

In production on a dedicated VPS (using `infrastructure/docker-compose.yml` and `infrastructure/Caddyfile`):
- **Wildcard DNS**: `A @ -> <VPS_IP>` and `A * -> <VPS_IP>`.
- **TLS & Routing**: Caddy terminates HTTPS automatically via ACME and reverse-proxies `<slug>.nao.one` to isolated non-root containers (`nao-app-<slug>`).
- **Database Option**: Either continue using Firestore or migrate to PostgreSQL using `prisma/schema.prisma`.
