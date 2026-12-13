# Architecture

## Current foundation
The application is a Next.js App Router modular monolith. The minimal server-rendered shell lives in `src/app`; versioned REST endpoints live under `src/app/api/v1`. Route handlers are intended to call feature services, which coordinate repositories and external adapters. No feature services or repositories are implemented yet.

```text
App Router UI / Route Handlers
        ↓ validated contracts
Feature Services (planned)
        ↓ domain operations
Repositories (planned) ─── Firebase Admin / Firestore (server only)
        ↓
External adapters: Cloudinary, payments, shipping, notifications (planned)
```

`server-only` guards Firebase Admin, server environment configuration, API error handling, and Cloudinary server config from client imports. API responses use a shared envelope and request ID. Health is intentionally dependency-independent and reports application liveness only; it does not claim Firebase or Cloudinary readiness.

## Runtime boundaries
- Node.js runtime for Firebase Admin and Node crypto handlers; no secrets in client bundles.
- Server Components by default. Add Client Components only for interactions and never use them as authorization boundaries.
- Shared UI and providers are added only when a feature needs them; avoid global client state without a clear use case.
- Firebase Admin initialization is lazy and uses ADC or explicit service-account fields. The Admin SDK bypasses Firestore Security Rules; service-level authorization remains mandatory.

## Planned platform concerns
Authentication/session verification and RBAC precede admin APIs. A shared persistent rate limiter, CSRF defenses, audit log, idempotency store, and transactional inventory/coupon services are prerequisites for sensitive commerce writes. Deployment topology must supply shared session/rate-limit/idempotency storage before horizontally scaled production use.
