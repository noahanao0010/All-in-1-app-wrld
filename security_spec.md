# NAO ONE — Firestore Security Specification

## 1. Data Invariants
1. Every document in `users`, `projects`, `deployments`, `envKeys`, `domains`, and `auditLogs` is owned by a single verified user (`ownerId == request.auth.uid`).
2. `deployments` and `envKeys` may only exist beneath a valid parent `projects/{projectId}` owned by the same verified user (enforced via `get()`).
3. Plaintext secret environment variable values are never written to Firestore; only key names and masked previews (`••••`) live in `envKeys`.
4. `ownerId`, `projectId`, and `createdAt` are immutable after creation.
5. `auditLogs` are append-only: clients may create entries tied to their own UID, never update or delete them.
6. Terminal deployment states (`failed`, `cancelled`) cannot transition back to `running`.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. **Identity Spoofing on Project Create**: `{ ownerId: "other-user", ... }` -> DENIED (`incoming().ownerId == request.auth.uid`).
2. **Unverified Email Write**: valid payload with `email_verified: false` -> DENIED (`request.auth.token.email_verified == true`).
3. **Shadow Field Injection**: project create containing `{ isAdmin: true }` -> DENIED (`keys().hasOnly(...)`).
4. **Oversized Document ID**: `projects/{'a'.repeat(200)}` -> DENIED (`isValidId` <= 128).
5. **Invalid Slug Injection**: `{ slug: "../etc/passwd" }` -> DENIED (regex `^[a-z0-9]+(?:-[a-z0-9]+)*$`).
6. **Client-Spoofed Timestamp**: `{ createdAt: "2020-01-01T00:00:00Z" }` -> DENIED (`incoming().createdAt == request.time`).
7. **Orphan Deployment Create**: creating deployment under non-existent `projectId` -> DENIED (`get()` parent check).
8. **Cross-Owner Read / List Scraping**: reading `projects` without `ownerId == request.auth.uid` -> DENIED (`allow list`).
9. **Audit Log Tampering**: updating or deleting an `auditLogs/{id}` doc -> DENIED (`allow update, delete: if false`).
10. **Owner Transfer Attack**: updating `projects/{id}` changing `ownerId` -> DENIED (immutable `ownerId` + `affectedKeys().hasOnly(...)`).
11. **Value Poisoning on Update**: updating `port` to `"9999"` string or `99999` -> DENIED (`isValidProject` checks `is int` and `>= 80 && <= 65535`).
12. **Plaintext Secret Field Injection**: adding `value: "sk-live-..."` to `envKeys` -> DENIED (`keys().hasOnly(...)`).
