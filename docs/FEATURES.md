# Feature responsibilities and dependencies

Everything in the module list below is **planned**, not implemented. The Phase 1 shell does not imply these workflows are functional.

## Business operations
- **Catalog:** products, categories/subcategories, brands, collections, attributes, variants, and specifications. Depends on media, taxonomy, permissions, and inventory contracts.
- **Inventory and stock history:** per-location stock, reservations, adjustments, immutable ledger. Depends on catalog, transactions, idempotency, and audit logging.
- **Orders and bulk orders:** immutable line/address/tax/price snapshots and lifecycle transitions. Depends on customers, catalog, inventory, taxes, payments, shipping, and idempotency.
- **Customers:** profiles and consent-aware customer records. Depends on authentication identity mapping, privacy controls, and audit rules.
- **Payments, transactions, refunds, returns/exchanges:** verified provider events, idempotent state transitions, and immutable financial records. Depends on orders, payment provider, RBAC, and audit log.
- **Shipping/delivery and invoices:** fulfillment tracking and reproducible invoice snapshots. Depends on orders, tax settings, and shipping provider.
- **Taxes/GST:** configurable jurisdiction/rate rules and historical snapshots. Depends on store settings and order creation.

## Marketing
- Coupons, weekly deals, flash sales, automatic discounts, and offers depend on catalog, pricing/tax rules, scheduling, inventory policy, and atomic usage limits.
- Abandoned carts depend on customer consent, cart events, notification preferences, and retention policy.
- Reviews depend on products, order verification, moderation, and abuse controls.
- Newsletter subscribers depend on consent capture, double opt-in, and unsubscribe handling.
- Notifications depend on templates, preferences, delivery providers, retry/idempotency, and audit trail.

## Website content management
- Banners, hero slider, features, homepage sections, pages, about, testimonials, process steps, teams, FAQs/categories, blog/categories, contact queries, office locations, headers, footers, navigation, and announcement bar depend on a publishing workflow, permissions, revision history, SEO metadata, and media library.
- Media library depends on signed Cloudinary uploads, ownership, metadata validation, and cleanup policy.

## Administration
- Admin users, roles, and granular permissions depend on verified identity, secure sessions, bootstrap policy, least-privilege RBAC, and audit logging.
- Activity/audit logs depend on an append-only event contract and actor/request metadata.
- Web/store/payment/shipping/notification settings depend on secret management and scoped permissions; secrets must not be stored as ordinary readable settings.
- SEO management depends on content publishing.
- Analytics/reports depend on defined event semantics and bounded aggregation/export jobs.
- Backup/recovery depends on retention, export verification, restore drills, and operational access control.

## Suggested implementation order
1. Admin identity, secure sessions, RBAC, audit logging, persistent rate limit, CSRF, and API request context.
2. Store settings and schema/index/migration conventions.
3. Catalog taxonomy/products/media and inventory ledger.
4. Customers, tax, orders, payment integration, shipping, refunds and returns.
5. Marketing and content publishing.
6. Analytics, reports, notifications, backup/recovery, then the customer storefront.
