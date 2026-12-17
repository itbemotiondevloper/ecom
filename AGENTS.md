# BeMotion Commerce Development Instructions

## Project status and scope
- This repository is a Next.js modular monolith for a future e-commerce administration platform.
- Implemented now: Phase 1 shell/API foundation and Phase 2 Firebase schema/database primitives. Phase 03 admin authentication, RBAC, CSRF and admin interfaces are under implementation and are not production-ready until `docs/PROGRESS.md` marks their security tests complete.
- Planned: business modules, integrations with live credentials, customer storefront. Do not describe planned functionality as working.
- Keep the current roadmap boundary unless the user explicitly changes it. Do not imply planned modules are implemented.

## Architecture and code organization
- Use App Router under `src/app`; REST endpoints live under `src/app/api/v1` and use Node runtime when Firebase Admin or Node APIs are needed.
- Keep route handlers thin. Put schemas in `src/lib/validation` or the owning feature, business rules in `src/server/services`, persistence in `src/server/repositories`, and external adapters under `src/lib`.
- UI belongs in `src/components`; reusable primitives in `src/components/ui`; feature-specific UI in `src/features`. Keep server and client components explicit.
- Put `import "server-only"` at the top of modules that access secrets, Firebase Admin, Cloudinary server credentials, or privileged server logic. Never import these from client components.
- Prefer small cohesive modules, strict TypeScript, explicit return types for public boundaries, and no `any` without a documented reason.

## Security rules (mandatory)
- Deny access by default. Enforce authentication and granular authorization on the server for every protected request and resource. UI hiding is never authorization.
- Validate all untrusted input with Zod on the server. Return the shared response envelope; do not expose stack traces, secrets, raw provider errors, or personal data in logs.
- Cookie-authenticated mutations require CSRF protection. Sensitive endpoints require persistent, shared rate limits. Use HTTP-only, Secure-in-production, SameSite cookies with narrowly scoped paths and rotation/revocation plans.
- Protect against IDOR and privilege escalation by checking permissions and resource ownership at every service boundary. Audit sensitive reads and writes.
- Never commit credentials or customer data. Use server-only secret variables and ADC or narrowly scoped service accounts. Firebase Admin bypasses Firestore Rules: explicitly authorize every privileged operation.
- Cloudinary uploads must use server-generated signed parameters and constrained resource types, formats, size, and folders. Never expose API secrets.
- Verify payment webhooks and signatures. Make order creation, payment/refund handling, coupon use, and inventory reservations idempotent and transaction-safe.
- Use Firestore transactions/batches for invariants, never assume relational joins or full-text search, and use cursor pagination with bounded page sizes.

## Data and API conventions
- Use consistent opaque document IDs, server timestamps, `createdAt`/`updatedAt`, actor metadata, schema versions, and explicit archival/soft-delete fields where lifecycle requires them.
- Store currency as integer minor units with ISO currency codes. Historical orders retain immutable product, address, tax, and price snapshots.
- Design indexes with query patterns. Avoid unbounded arrays and unbounded collection reads. Document migrations and backward compatibility.
- APIs use `/api/v1`, appropriate HTTP methods/status codes, request IDs, structured logs, predictable success/error shapes, validated filters/sorts, and no-store for sensitive responses.

## Quality and workflow
- Use npm and stable compatible versions. Keep Node versions aligned with `.nvmrc` and `package.json` engines.
- Before marking a module complete, update relevant docs and add unit, emulator integration, and end-to-end coverage appropriate to the behavior. Tests must only use emulators or isolated fixtures, never production data.
- Keep `tests/unit` and `tests/integration` isolated via their dedicated Vitest configs. Integration scripts must pin the demo Firebase project and reject non-loopback emulator hosts. On Windows, E2E cleanup may terminate only processes spawned by its own runner.
- Run `npm run lint`, `npm run typecheck`, `npm test`, relevant emulator integration tests, and `npm run build`. Do not claim checks that were not run or passed.
- Do not invent production behavior, remove working features silently, hardcode configurable business settings, or add test data as a substitute for a backend.
- Every new module must document its responsibilities, dependencies, collection/query design, API contracts, permissions, audit events, failure modes, and migration approach.

## Planned modules
See `docs/FEATURES.md` for responsibilities and dependency order. Update `docs/PROGRESS.md`, architecture/database/API/security documentation, and decisions when implementation changes.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
