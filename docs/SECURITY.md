# Security baseline

Phase 1 includes a default-deny Firestore client rules file, server-only markers for privileged integrations, Zod environment parsing, and generic API error handling. Phase 03 now implements emulator-focused administrator sign-in/session, RBAC, CSRF, Firestore-backed rate limits, protected admin APIs and audit reads/writes. This feature set remains in progress until its dedicated emulator and authenticated E2E security tests pass. Payment webhooks and signed upload endpoints are not implemented.

## Required before privileged functionality
- Verify Firebase ID tokens server-side, exchange them for revocable HTTP-only session cookies, and validate/revoke sessions on every request. Cookies must use Secure in production, HttpOnly, SameSite=Lax/Strict, narrow Path, and a `__Host-` prefix only when its constraints are satisfied.
- Build deny-by-default RBAC with an explicit permission matrix and protected bootstrap for initial admins. Re-check permission and resource scope in the service layer to prevent IDOR and privilege escalation.
- Add CSRF tokens/origin checks to cookie-authenticated mutations and a distributed persistent limiter before exposing sensitive routes.
- Write append-only audit events for privilege, financial, inventory, and configuration changes.
- Use Admin SDK only in server-only modules; Firestore Rules do not constrain it. Add repository tests against emulators and authorize before every read/write.
- Sign Cloudinary uploads server-side with constrained paths, file types, and sizes. Keep secrets server-side.
- Verify payment webhook signatures, timestamp/replay windows, and event IDs. Use idempotency keys and Firestore transactions for orders, payments, refunds, stock, and coupon quotas.
- Return generic errors, redact secrets/PII from logs, and establish key rotation, backup/restore, retention, and incident response procedures.

No production credentials are required for the Phase 1 shell. Keep `.env.local`, service account files, and generated secrets out of Git.
# Phase 2 database controls

Server-only Firestore/Admin modules are guarded by `server-only`; the Admin adapter refuses production project IDs when emulator mode is configured. Emulator scripts pin a demo project and local hosts. The Firestore client rules default deny. Zod document validation, allowlisted pagination, atomic unique-key helpers, admin session auth, RBAC, CSRF, persistent rate limits, protected admin APIs and audit events are implemented and tested locally. CSP and baseline browser security headers are configured. Authenticated browser workflows, MFA, invitation email delivery, production bootstrap, signed upload endpoints and payment webhooks remain incomplete.
