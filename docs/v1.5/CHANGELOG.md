# NAO ONE — V1.5 Evolution Notes

## What Was Preserved from V1
- All 6 custom generated pixel-art illustrations under `/src/assets/images/`.
- Full Firebase Authentication & zero-trust Firestore security rules (`firestore.rules`).
- Express control plane (`server.ts`) with real 8-stage deployment engine, live `/apps/:slug/` gateway, safe ZIP inspection, GitHub SSRF-safe import, AES-256-GCM secret vault, real OS monitoring, and Gemini Helper Bot (`gemini-helium`).

## Added in V1.5
- **Domain Town** (`src/components/DomainTownView.tsx`): dedicated hub for subdomain/path routes, DNS instructions, instant local gateway links, and copyable Caddyfile config.
- **Archive House** (`src/components/ArchiveHouseView.tsx`): portable ZIP backup exports, release links, archived project restoration, and confirmed deletion.
- **Global Search** (`Cmd/Ctrl+K`) & **Contextual Help Guide** (`src/components/GlobalSearchModal.tsx`).
- **Expanded World Locations Navigation**: all 9 locations unified in desktop sidebar and mobile bottom navigation.
- **My Apps Grid / List View Switch** and **Duplicate Metadata** action.
