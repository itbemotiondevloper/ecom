# Firestore data architecture

Firestore is the planned primary operational store. Phase 2 implements validated schemas and database primitives, not business CRUD or APIs. Admin SDK access is server-only and bypasses Security Rules, so every privileged operation must be explicitly authorized by a service before a repository call.

## Collection families (planned)
| Family | Collections | Access/query patterns |
|---|---|---|
| Identity | `adminUsers`, `roles`, `permissions` | lookup by auth UID/email; role assignment by UID |
| Catalog | `products`, `categories`, `brands`, `collections`, `attributes` | status/category/brand plus stable ordering; slug uniqueness registry |
| Inventory | `inventory`, `stockMovements`, `reservations` | product/location lookup; movement history by product and time |
| Commerce | `customers`, `orders`, `payments`, `refunds`, `returns` | customer order history; order status/date; provider transaction ID |
| Marketing | `coupons`, `couponRedemptions`, `campaigns`, `carts`, `reviews`, `subscribers` | active window/status; atomic redemption counters and unique redemption keys |
| Content | `media`, `pages`, `blogs`, `faqs`, `navigation`, `siteSections` | publication status/locale/order; bounded public listings |
| Operations | `settings`, `auditLogs`, `idempotencyKeys`, `jobs` | singleton settings docs; append-only time-indexed logs; key lookup |

See [DATA_DICTIONARY.md](DATA_DICTIONARY.md) for planned fields, ownership and lifecycle; [DATA_RELATIONSHIPS.md](DATA_RELATIONSHIPS.md) for relationships and transaction boundaries; and [FIRESTORE_INDEXES.md](FIRESTORE_INDEXES.md) for index conventions. They describe planned contracts, not implemented business collections. Implemented root collection names and initial indexes are recorded in `src/server/db/collections.ts` and `firestore.indexes.json`.

## Data rules
- Use consistent generated document IDs; never trust user-provided document paths for authorization.
- Store money as integer minor units plus ISO 4217 currency code. Keep tax, discounts, and shipping snapshots on orders.
- Use server-generated timestamps and actor metadata. Version documents with `schemaVersion`; document backfills and dual-read/write migration windows.
- Keep order line, price, tax, shipping address, and product display snapshots immutable after placement. Track subsequent changes as events/adjustments.
- Use transactions for unique slug/email-like constraints, inventory reservations, coupon quotas/redemptions, order idempotency, and payment/refund transitions. Use explicit uniqueness registry documents where Firestore lacks a unique constraint.
- Prefer soft deletion/archive for catalog/content. Financial and audit records are append-only and retained under policy.
- Avoid arrays that grow with activity; use subcollections or top-level records. Paginate with document cursors and finite page limits; no unbounded `.get()` calls.
- Firestore has no relational joins or native full-text search. Denormalize read snapshots intentionally and define an external search/indexing plan when needed.
- Persisted schemas are in `src/server/db/schemas`; writes receive server timestamps and actor metadata, while invalid reads fail closed.
- Cursor pagination is bounded to 1–100 documents, allowlisted sort/filter fields, five distinct filters maximum, and a document-ID tiebreaker. Each continuation query must use the returned immutable Firestore query from `startAfter`.
- Cursors preserve string/number/boolean values and Firestore Timestamps as exact seconds plus nanoseconds (Firestore persists timestamps at microsecond precision). They include a digest binding them to collection path, filters, sort field and direction. The digest is a query-compatibility check, not a signature, permission, or authorization credential; every page request must re-run authentication and authorization. Cursors contain no collection path or client-selected query fields.
- Pagination is not a multi-request snapshot. Inserts sorting before the cursor may not appear in later pages; inserts after it may appear. Deleted rows reduce later page sizes. Reordering/updates to a sort field between requests can cause skips or repeats. For stable exports/reports use a snapshot/export workflow or immutable ordering key and a bounded dataset window.
- Migration and backup expectations are documented in [MIGRATIONS.md](MIGRATIONS.md) and [BACKUP_RECOVERY.md](BACKUP_RECOVERY.md).
