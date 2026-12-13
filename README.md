# BeMotion Commerce

BeMotion Commerce is a server-first foundation for a modular e-commerce administration platform. Phase 1 established the Next.js shell and shared API primitives. Phase 2 adds Firebase document schemas and server-side database foundations: validated persistence, cursor pagination, transactional unique keys, audit append and migrations. Admin login/RBAC, business APIs/CRUD, production connectivity and storefront remain planned.

## Requirements
- Node.js 24.15 or later (`.nvmrc` pins 24.15.0)
- npm 11+

## Local development
1. Copy `.env.example` to `.env.local`. Emulator settings target the explicit `demo-bemotion` project; no Admin credentials are needed for local emulator work.
2. Install packages with `npm ci` on Node 24.15+.
3. Start the app with `npm run dev` and open [http://localhost:3000](http://localhost:3000).
4. Check [http://localhost:3000/api/v1/health](http://localhost:3000/api/v1/health).
5. Install Java 21+ for the current pinned Firebase CLI and start Auth and Firestore emulators with `npm run emulators` for integration work. CLI 15.39.0 warns that a future v16 will require Java 25. Emulator scripts reject non-demo project IDs and non-local hosts. If the CLI cannot write its user update-check cache in a restricted shell, set `XDG_CONFIG_HOME` to a writable temporary directory for that terminal session.

## Quality commands
- `npm run lint`
- `npm run typecheck`
- `npm test`
- `npm run emulators:exec` (Firestore integration test isolated to the local emulator)
- `npm run test:e2e` after `npm run build` (starts and cleans up a test-owned production server on an available local port; installs Chromium once with `npx playwright install chromium`)
- `npm run build`

See [docs/DEVELOPMENT_ROADMAP.md](docs/DEVELOPMENT_ROADMAP.md), [docs/DATABASE.md](docs/DATABASE.md), [docs/SECURITY.md](docs/SECURITY.md), and root `AGENTS.md` before adding a module. Required manual setup is in [docs/PROGRESS.md](docs/PROGRESS.md).

## Dependency security status
The latest production dependency audit is clean. The full development dependency audit has 13 moderate findings in Firebase CLI's transitive tree; the high `tar` finding and RE2 advisories were remediated. See [docs/SECURITY_TESTING.md](docs/SECURITY_TESTING.md) for package chains, advisories, verification, and mitigation notes.
