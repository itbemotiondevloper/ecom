# Development roadmap

1. **Phase 1 – Foundation (current):** Next.js app, modular folders, dependencies, environment/configuration, API conventions and health route, emulators, CI/testing setup, and permanent documentation.
2. **Phase 2 – Admin security:** Firebase identity verification, secure session lifecycle, RBAC/permissions, CSRF, persistent rate limits, request context, and audit logging. Gate all later admin APIs on these controls.
3. **Phase 3 – Store configuration and catalog:** settings, schema/index migration discipline, taxonomy, products/variants/specifications, media signing, and catalog tests.
4. **Phase 4 – Inventory and customers:** stock ledger/reservations/adjustments, customer records, and privacy/retention controls.
5. **Phase 5 – Commerce:** taxes/GST, order snapshots, payment webhooks, invoices, shipping, refunds, returns/exchanges, and bulk orders with idempotency.
6. **Phase 6 – Marketing and content:** discounts, coupons, deals, carts, reviews, subscribers, notifications, CMS, and media workflows.
7. **Phase 7 – Operations and storefront:** reports/analytics, backup/restore, performance/observability, then the customer storefront.

Each module must be independently reviewable, permissioned, tested with emulators/isolated environments, and documented before it is marked complete. Revisit sequencing based on confirmed business workflows.
# Phase 2 — Foundation stabilization and Firestore database architecture

Completed: emulator safety gates, schemas and database primitives, migration/unique-key/audit foundations, indexes and data architecture documents. Emulator validation awaits Java installation. Authentication/RBAC and business repositories remain future work.
