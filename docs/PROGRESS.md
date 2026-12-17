# Progress

Updated: 2026-12-13

## Implemented in Phase 1
- Initialized Next.js App Router, TypeScript strict mode, ESLint, Tailwind CSS, `src/`, and `@/*` alias.
- Added requested UI/data/integration/test dependencies and a minimal internal platform shell.
- Added shared API success/error formats, request IDs, generic error mapping, JSON validation helper, and bounded cursor pagination schema.
- Added `GET /api/v1/health` (liveness only), typed server/public environment access, Firebase client auth initialization, lazy Firebase Admin Firestore adapter, Cloudinary server adapter, and `server-only` boundaries.
- Added Firebase Auth/Firestore emulator configuration with Firestore default-deny rules and empty index file; unit and local-only Firestore emulator integration tests; Playwright and GitHub Actions CI scaffolding.
- Added the root permanent agent instructions and architecture, feature, database, API, security, roadmap, decisions, and progress documentation.

## Implemented in Phase 2
- Added Firestore schemas for catalog primitives, inventory, media/content, store settings and operational records, with integer minor-unit money and shared metadata rules.
- Added server-only database references, validated serialization, transaction/batch helpers, allowlisted cursor pagination and emulator-safety gates.
- Added transaction-safe unique-key claims/releases, an append-only audit helper, a resumable lease-based migration runner, emulator seed/migration scripts and initial query indexes.
- Added the supplied public Firebase web configuration to ignored `.env.local`; its client SDK points to local Auth/Firestore emulators. No Admin credentials or live service connectivity were configured.
- Added data dictionary, relationship, index, migration, backup/recovery and business-rule documentation.

## Phase 03 implementation status (in progress; not production-ready)
- Added Firebase Auth ID-token exchange for revocable HTTP-only session cookies, session registry/revocation checks, email verification and recent-auth checks, an emulator-only Super Admin bootstrap, and login/logout/current-session endpoints.
- Added a code-owned permission catalogue, protected system roles, role/user/audit query and mutation APIs, server-side permission checks, CSRF double-submit/origin checks, and Firestore-backed rate-limit counters.
- Added functional login, admin shell, dashboard/profile, administrator and role management, and read-only audit log interfaces backed by these APIs.
- Added Firestore indexes for admin and audit query patterns and TTL field overrides for session/rate-limit cleanup.
- Added focused unit coverage for permission delegation and CSRF checks. The existing emulator suite still covers only the Phase 2 database foundation; Phase 3-specific emulator and authenticated browser regression coverage remains incomplete.
- Phase 3 is not marked complete: full security review, Phase 3 emulator tests, authenticated Playwright coverage, CSP/security headers, delivery of invitation email, MFA, and production bootstrap/deployment are pending. The default Turbopack production build could not create a Windows junction in the sandbox; `npm run build -- --webpack` passed.
- Latest checks: 16 unit tests, 14 emulator integration tests, and 3 Playwright tests pass. Lint, typecheck, and `npm run build -- --webpack` pass. Emulator execution uses a temporary writable CLI config directory and exits 0. E2E verifies the health endpoint, login screen, and anonymous API rejection; authenticated browser flows remain pending.

## Not implemented
- Catalog, inventory, orders, customers, payment/shipping/refund, CMS/marketing, analytics, and storefront modules.
- Admin authentication is currently local/emulator-focused; invitation emails are not delivered, MFA is not implemented, and no production Super Admin provisioning path is available.
- Product/catalog, inventory, orders, customers, payment/shipping/refund, CMS/marketing, analytics, or storefront features.
- No production Firebase Admin or Cloudinary secrets were configured, and no external connection has been verified.

## Manual setup
- `.env.local` contains public web config and local emulator endpoints and is Git-ignored. Never place Admin credentials in public variables.
- Firebase CLI 15.39.0 integration verification used Temurin Java 21.0.13.1 from `C:\Program Files\Eclipse Adoptium\jdk-21.0.13.10002-hotspot`. The Codex process had inherited `JAVA_HOME` pointing to Java 8 although the machine-level variable points to JDK 21; the user-level `JAVA_HOME` is empty. Verification set Java 21 only for the command. Restarting the terminal/Codex after environment changes should refresh inherited variables; global settings were not modified.
- Firebase CLI 15.39.0 warns Java below 25 is deprecated and will be unsupported in CLI v16. Java 21 works for the currently pinned CLI; upgrade Java before upgrading Firebase CLI to v16. If the Firebase CLI cannot write the sandboxed user update-check store, verification used a writable temporary `XDG_CONFIG_HOME`; this does not change emulator project selection.
- Project baseline remains Node 24 LTS (`.nvmrc` pins 24.15.0; `package.json` requires >=24.15). The host Node 26.15.0 and npm 11.21.3 were used successfully. Keep CI and deployment on the pinned Node 24 line unless a separately reviewed runtime change is made.
- Scripts explicitly target `demo-bemotion` and loopback hosts; never point tests at production.
- Install Playwright Chromium with `npx playwright install chromium` before end-to-end tests.
- Configure GitHub Actions permissions/branch protection and production secrets only in the deployment environment when a deployment target is selected.

## Phase 02.1 verification status
Verification ran on 2026-12-13 using Node `v26.15.0`, npm `11.21.3`, Temurin Java `21.0.13.1`, Next.js `16.5.1`, and local Firebase CLI `15.39.0`. The first emulator attempt passed all tests but the CLI exited nonzero while trying to write its user update-check store. Re-running with a temporary writable `XDG_CONFIG_HOME` fixed that environment-only teardown error; it did not change test code or target project.

- `npm run lint`: passed, exit code 0 (no lint diagnostics; roughly 30 seconds in this Windows environment).
- `npm run typecheck`: passed, exit code 0.
- `npm test`: passed, 2 files / 11 unit tests.
- `npm run emulators:exec`: passed twice after the final pagination changes, exit code 0. Each run started Auth and Firestore under `demo-bemotion`, ran 5 integration files / 13 tests, then reported both emulators shutting down. The pagination integration file has 7 tests and passed in both runs (14 successful pagination test executions total).
- `npm run test:e2e`: passed, 1 Playwright Chromium health-endpoint test. The revised runner selected an available loopback port, started the production server as its own child, and confirmed its process tree exited. It uses `taskkill /T` only for the server PID it spawned and exits with the test result.
- `npm run build`: passed, production build completed with Next.js 16.5.1 / Turbopack.
- `npm audit --omit=dev`: attempted, failed before advisory evaluation because `registry.npmjs.org` DNS resolution returned `ENOTFOUND`; audit status is unverified.
- `npm audit`: attempted, same registry DNS failure; full dependency audit status is unverified.
- Rules/security regression: default-deny `firestore.rules` was not changed; emulator tests for unauthenticated and signed-in browser denial passed in both integration runs. All database tests were restricted to the demo emulator.

### Pagination defect and fix
`queryPage` built the correct ordered query with a document-ID tiebreaker and generated a cursor containing the last sort value and ID. However, it called Firestore's immutable `query.startAfter(...)` and discarded the returned query. The second request therefore executed the original first-page query. The fix assigns the returned query before applying the bounded lookahead limit. Cursor validation now checks the value type, sort field/direction, and a SHA-256 query digest binding collection path and canonical filters; timestamps round-trip as exact seconds/nanoseconds, avoiding millisecond precision loss. A regression fixture uses distinct timestamps within the same millisecond. Firestore persists timestamps at microsecond precision. Cursor length validation is aligned at 1200 characters across the database helper and API pagination schema.

The expanded isolated integration tests cover first/second/third/final pages, empty/single/exact-size sets, duplicate sort values, ascending/descending document-ID tie-breaking, approved and denied filters/sorts, malformed and incompatible cursors (including collection scope), minimum/maximum page limits, timestamp sorting with sub-millisecond cursor precision, and no repeats/skips across an unchanged dataset. Fixtures are cleaned in `afterEach`, including on assertion failure.

Pagination is not snapshot isolation across requests: inserts before a cursor may not appear later, later inserts may appear, deletes shorten pages, and changing sort values can lead to repeats or skips. Every request still needs independent authentication and authorization; a cursor is not an access token.

### Remaining blockers
- Security advisories could not be queried because npm registry DNS was unavailable; rerun both audit commands with registry access.
- The Codex process environment still inherits stale Java 8 `JAVA_HOME`; the JDK 21 install is present and machine-level configuration is correct, but a fresh terminal/Codex process is needed to inherit it by default.
- Firebase CLI's Java 21 deprecation warning means JDK 25 is required before moving to Firebase CLI v16.
- Phase 03 security regression coverage and production readiness remain pending as listed above.

## Phase 02.2 dependency security remediation

Verification ran on 2026-12-13 after remediation using Node `v26.15.0`, npm `11.21.3`, Temurin Java `21.0.13.1`, Next.js `16.5.1`, and Firebase CLI `15.39.0`.

- Before remediation, the full audit reported 15 findings: 14 moderate and 1 high. The production dependency audit reported 0.
- Applied the compatible non-force `npm audit fix`: `re2` moved from `1.24.1` to `1.27.2`, fixing its advisories. Firebase CLI remains a development dependency at `15.39.0`.
- Resolved the high `tar` finding with a Firebase CLI scoped override to `tar@8.1.8`. The CLI's local archive creation/listing API was smoke-tested successfully, and Auth/Firestore emulator integration tests passed with this dependency graph. No Firebase CLI major downgrade or v16 upgrade was applied.
- Final `npm audit --omit=dev`: 0 findings (exit 0). Final full `npm audit`: 13 moderate, 0 high, 0 critical (exit 1 because moderate development dependency findings remain).
- Remaining vulnerable dependency chains are development-only through `firebase-tools@15.39.0`: `@google-cloud/pubsub@5.3.1` → `@opentelemetry/core@1.30.1` (GHSA-8988-4f7v-96qf); `archiver@7.0.1` → `archiver-utils@5.0.2` → `glob@10.5.0` / `minimatch@9.0.9` and `zip-stream@6.0.1`; `exegesis@4.3.0` → `glob@10.5.0`; `gaxios@6.7.1` → `uuid@9.0.1` (GHSA-w5hq-g745-h8pq); and `google-gax@5.0.8` → `rimraf@5.0.10` → `glob@10.5.0`. The remaining direct advisory identifiers are glob GHSA-3g3m-2fjr-6pw4 and GHSA-c6wh-w8c3-cv3g, and minimatch GHSA-g3hv-75wg-m249 and GHSA-c859-jr93-m5j4. Npm reports the broader chains as 13 moderate package findings. The only offered Firebase CLI full-tree remediation is a breaking downgrade to `14.23.0`; do not apply without a supported compatible upstream release and full verification. These packages can execute in developer/CI workflows, so exposure is limited to those environments, not harmless. Keep Firebase CLI dev-only, restrict CI permissions and untrusted project inputs, and re-audit when a compatible Firebase CLI/transitive update is available.
- Firebase CLI 15.39.0 continues to run on Java 21 and prints its notice that CLI v16 will require Java 25. No global Java/Node configuration was changed.
- `npm run lint`: passed (exit 0).
- `npm run typecheck`: passed (exit 0).
- `npm test`: passed, 2 files / 11 tests.
- `npm run emulators:exec`: passed, Auth and Firestore started on `demo-bemotion`, 5 files / 13 tests passed, and both emulators shut down (exit 0).
- `npm run test:e2e`: passed, 1 Playwright Chromium test; the runner confirmed its test-owned Next.js process tree exited.
- `npm run build`: passed with Next.js 16.5.1.
- No production credentials or Firebase project were used. E2E cleanup remained scoped to the process spawned by the runner.
