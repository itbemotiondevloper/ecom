# Security and emulator verification

Phase 02.1 checks use the Firebase Local Emulator Suite only. `emulators:exec` pins `demo-bemotion`, and `assertEmulatorOnly` requires loopback hosts and rejects production project IDs. Firestore client rules remain deny-by-default; the integration suite verifies anonymous and signed-in browser reads/writes are denied. Admin SDK calls in the suite point to the local Firestore emulator.

## Current coverage
- Firestore Rules Unit Testing exercises denial of unauthenticated and authenticated client access to privileged documents.
- Unique-key tests exercise concurrent claims, resource+claim atomicity, release/reclaim and archived-state behavior.
- Audit/migration tests exercise append-only audit event writes, dry run, checkpoints, idempotent completion and migration lease exclusion.
- Pagination tests exercise bounded cursor traversal, compatibility checks, filter/sort allowlists, timestamps and edge page sizes.

Unit tests run separately through `npm test`; emulator-backed tests run through `npm run emulators:exec`. The integration config includes only `tests/integration/**/*.test.ts` and does not merge unit test globs.

No production project, credentials, customer data, live payment provider or Cloudinary account is used in tests. Phase 03 unit and Auth/Firestore emulator tests cover permission delegation, CSRF binding, protected API denial, Super Admin bootstrap and session creation/verification. E2E currently covers public health, login screen, and anonymous admin API rejection; full authenticated workflows remain pending.

`npm audit --omit=dev` and `npm audit` require npm registry access. If DNS/network access is unavailable, the result is **unverified**, not a clean audit. Firebase CLI may need a writable temporary `XDG_CONFIG_HOME` in restricted Windows sessions because its update notifier writes to the user config store.

## Phase 02.2 dependency audit (2026-12-13)

The pre-remediation full audit found 15 vulnerabilities (14 moderate, 1 high); the production-only audit found 0. A compatible, non-force `npm audit fix` updated `re2` 1.24.1 → 1.27.2. A Firebase CLI scoped override updates `tar` to 8.1.8 to clear the high finding. The exact CLI archive call shape (`tar.create` with gzip/file/cwd/portable followed by `tar.list`) passed a local smoke check. The complete Auth/Firestore emulator suite then passed with the override.

Final audit results: `npm audit --omit=dev` returned 0 vulnerabilities (exit 0); `npm audit` returned 13 moderate, 0 high, 0 critical (exit 1). The remaining findings are in the development-only Firebase CLI tree, not production dependencies. Relevant advisories: GHSA-8988-4f7v-96qf (`@opentelemetry/core@1.30.1`); GHSA-3g3m-2fjr-6pw4 and GHSA-c6wh-w8c3-cv3g (`glob@10.5.0`); GHSA-g3hv-75wg-m249 and GHSA-c859-jr93-m5j4 (`minimatch@9.0.9`); GHSA-w5hq-g745-h8pq (`uuid@9.0.1`). Affected chains also include archiver 7.0.1 / archiver-utils 5.0.2 / zip-stream 6.0.1, exegesis 4.3.0, google-gax 5.0.8 and rimraf 5.0.10. Npm offers Firebase CLI 14.23.0 as the full-tree fix, a breaking downgrade from 15.39.0; it was rejected. CLI v16 was not selected because it requires Java 25. Restrict CLI execution to trusted CI jobs and demo/local projects, keep its permissions narrow, and re-audit on compatible upstream releases. These findings remain real risks to developer and CI environments.

Verification after dependency changes: lint, typecheck, 11 unit tests, 13 emulator integration tests, 1 Playwright E2E test, production build, and a zero-finding production audit all passed. The emulator suite used only `demo-bemotion`; Auth and Firestore shut down successfully. Firebase CLI 15.39.0 remains a devDependency and worked with Java 21.0.13.1.
