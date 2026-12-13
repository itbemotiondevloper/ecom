# Architecture decisions

## 2026-12-12 — Next.js modular monolith
Use Next.js App Router and TypeScript strict mode for the internal admin application and versioned REST API. This keeps the first deployment cohesive while preserving feature/service/repository boundaries.

## 2026-12-12 — Node 24 baseline
Pin Node 24.15.0 in `.nvmrc` and require Node >=24.15. Next.js 16 requires >=20.9; the selected Firebase package graph declares Node 24.12 for transitive modules; and the installed Next.js Vitest guide requires Node 24.15 for Vitest 5. The local runtime is Node 26.15.0, which satisfies this baseline.

## 2026-12-12 — Firebase Admin and Firestore
Use Firebase Admin only server-side. Admin bypasses Security Rules, so authorization must be enforced at each privileged service boundary. Firestore client rules begin with deny-all.

## 2026-12-12 — Firestore modeling
Use bounded cursor-paginated documents, explicit denormalized snapshots, server timestamps, integer minor-unit prices, schema versions, transactions for invariants, and documented composite indexes. Firestore does not provide relational joins or native full-text search.

## 2026-12-12 — API envelope and errors
All REST endpoints under `/api/v1` use shared success/failure envelopes and request IDs. Internal exceptions are logged without stack or provider details in responses.

## 2026-12-12 — No credentials in Phase 1
Local app shell and health liveness work without production Firebase/Cloudinary credentials. External readiness is deliberately not asserted by health.
# Phase 2 decisions

- Use bounded Zod schemas at persistence/API boundaries and apply server timestamps/actor metadata centrally.
- Money uses integer minor units and explicit ISO currency; percentage calculations use integer basis points.
- Firestore uniqueness is represented by deterministic SHA-256 registry documents claimed in the same transaction as writes.
- Generic pagination requires allowlisted sort/filter fields, a stable document-ID tiebreaker, bounded page sizes and opaque base64url cursors.
- Migration registry starts empty; no synthetic business migrations or seed data are run implicitly.
- Local emulator use is limited to `demo-bemotion` and loopback; production Admin credentials are not part of setup.
- Firestore cursors hash-bind collection path, approved filters, sort field and direction; they remain untrusted input and do not grant access. Pagination uses the query returned by immutable `startAfter` and preserves timestamp seconds/nanoseconds without converting through lossy milliseconds.
- Emulator integration tests have a dedicated Vitest config, separate from unit tests. On Windows Playwright starts a test-owned production server on an available local port and terminates only that server process tree, avoiding shell-wrapper orphaning.
- Node 24 LTS (`.nvmrc` 24.15.0) remains the reproducible project baseline; this host runs Node 26.15.0 and passed the checks. Do not change global Node based on this project.
- Firebase CLI 15.39.0 supports Java 21 for current emulator runs, with a deprecation warning that CLI v16 will require Java 25. If its config cache is unwritable in a sandbox, set `XDG_CONFIG_HOME` to a temporary writable directory for the command.

## 2026-12-13 — Dependency security remediation
Keep Firebase CLI 15.39.0 as a development-only dependency: the available npm full-tree fix proposed the breaking downgrade to 14.23.0, while CLI v16 requires Java 25. Apply npm's compatible non-force fix for RE2 and pin `tar@8.1.8` only under `firebase-tools` to remediate the high tar advisory. The CLI's archive API smoke check and Auth/Firestore emulator suite passed with that override. Do not override the remaining vulnerable Firebase CLI transitive packages without confirming their consumer APIs and rerunning the emulator suite. The remaining 13 moderate findings are development/CI exposure and must be tracked and re-audited; production dependencies audited clean.
