# Firestore data dictionary

This is the planned logical dictionary. Phase 2 currently implements schemas for products, variants, categories, brands, attributes, inventory, media assets, basic content, store settings and operational primitives. Other records below are plans only; no CRUD or APIs are implied.

## Shared conventions

| Field | Type | Rule |
|---|---|---|
| document ID | string | Firestore generated or deterministic server-generated ID; validate with `documentIdSchema` |
| schemaVersion | integer | Required on persisted records; migration runner defines compatibility transitions |
| createdAt, updatedAt | Firestore Timestamp | Server-generated only |
| createdBy, updatedBy | string | Verified actor ID on mutable records |
| deletedAt, deletedBy | Timestamp/string nullable | Optional soft delete for reusable content/catalog records |
| money | integer + ISO currency | Minor units, never float; immutable order snapshots |

All documents are bounded in size, arrays are capped, and growing histories use subcollections or separate top-level documents. Queries must be cursor-paginated and indexed. Retention periods for customer/financial records require applicable legal and business policy before launch.

## Planned collections

| Path / ID | Core fields and types | Relationships and query patterns | Validation, access and lifecycle |
|---|---|---|---|
| `adminUsers/{authUid}` | authUid, email, displayName, status, roleIds[] | Firebase Auth UID; lookup by UID/status | Admin-only; verified claims and role grants; disable, do not erase audit history |
| `roles/{roleId}`, `permissions/{permissionId}` | name, permissionKeys[], status, version | role assignment references role ID | Deny by default; permission catalogue is code-owned; privileged edits audited |
| `products/{productId}` | name, slug, descriptions, categoryIds[], brandId, specs/attributes, media[], SEO, publicationStatus, featured, requiresShipping, taxCode | Category/brand/collection references; status/category/brand + updatedAt | Phase 2 Zod schema; archive/soft delete; unique slug claim |
| `products/{productId}/variants/{variantId}` | sku, barcode, attributes[], mrp/selling/cost minor units, currency, media, dimensions, status | Parent product; SKU unique registry; query by status | Phase 2 schema enforces prices/attribute uniqueness; archive; inventory points to variant |
| `categories/{categoryId}`, `brands/{brandId}`, `collections/{collectionId}`, `attributes/{attributeId}` | name, slug, status, parent/ancestor IDs, displayOrder; brand logo; collection rules; attribute type/options | Products reference IDs; ordered active listing | Schemas implemented for category/brand/attribute; uniqueness registry; soft archive |
| `warehouses/{warehouseId}`, `inventory/{inventoryId}` | warehouse address/status; inventory variantId, warehouseId, onHand, reserved, lowStockThreshold | One inventory key per warehouse+variant; query by variant/warehouse | Inventory invariant schema implemented; mutations transaction-safe; preserve inventory history |
| `stockMovements/{movementId}`, `reservations/{reservationId}` | signed quantity delta, reason, actor, reference; reservation order/variant/warehouse/quantity/status/expiry | Movement history by variant/time; reservation lookup by order/status | Append-only movement; transaction-safe reserve/release/consume |
| `customers/{customerId}/addresses/{addressId}` | verified contact, normalized address, default flag | Customer subcollection; bounded page | PII access restricted; retention/erasure policy required |
| `orders/{orderId}` | customer snapshot, lines and product snapshots, totals in minor units, currency, tax/shipping/discount, payment/fulfillment status, idempotency reference | Customer/date/status; child records by order | Immutable placement snapshot; transaction-safe create/inventory reservation; cancellation as events |
| `orders/{orderId}/items/{itemId}`, `events/{eventId}` | immutable line snapshots; event type/time/actor/redacted details | Parent order | Append-only; no unbounded embedded event list |
| `payments/{paymentId}`, `transactions/{transactionId}`, `refunds/{refundId}` | provider refs, orderId, amountMinor, currency, status, idempotency key, verified webhook metadata | Order/provider transaction lookup | Server-only; signed webhook verification; idempotency; append financial history |
| `returns/{returnId}`, `returnItems/{itemId}` | order/customer, reason/status, quantities, disposition, refund reference | Order/customer/status + createdAt | Permission-checked transitions; audit and immutable resolution history |
| `shipments/{shipmentId}`, `invoices/{invoiceId}`, `taxRules/{ruleId}` | carrier/tracking/status; invoice number/order/tax snapshot; jurisdiction/rates/version | Order/date/status; tax rule jurisdiction/effective date | Transactional invoice numbering; tax snapshots immutable after order placement |
| `coupons/{couponId}`, `couponRedemptions/{redemptionId}`, `campaigns/{campaignId}` | code, window, limits, discount rule; customer/order usage; campaign schedule | Active window/status; redemption by customer/coupon | Code uniqueness and quotas transactional; archive; integer discount calculation |
| `carts/{cartId}`, `reviews/{reviewId}`, `subscribers/{subscriberId}` | customer/session, bounded item refs; product/rating/moderation; normalized email/consent | Abandoned cart last activity; product/moderation; subscriber status | PII scoped; rate-limited public intake planned; consent and deletion policy |
| `mediaAssets/{assetId}` | provider public ID, resource type, dimensions, bytes, format, alt text, owner | Referenced by product/content IDs | Server-signed upload; deletion checks references; no secrets stored |
| `pages/{pageId}`, `blogs/{blogId}`, `banners/{bannerId}`, `faqs/{faqId}` | slug/title/body/status/publishedAt/schedule/SEO/order | Public listing by status/locale/order | Phase 2 schemas for basic content; sanitize HTML; drafts admin-only; archive and slug uniqueness |
| `siteSections/{sectionId}`, `navigationMenus/{menuId}`, `settings/{settingId}` | typed section payload/order; bounded menu tree; versioned singleton settings | Keyed singleton reads; public-safe projection only | Basic settings schema implemented; strict config validation; sensitive settings excluded from client |
| `contactQueries/{queryId}`, `newsletterSubscribers/{subscriberId}` | contact message/status/createdAt; email/consent/source | Inbox by status/time; email lookup | Rate-limited intake planned; minimize PII and set retention |
| `auditLogs/{eventId}`, `jobs/{jobId}`, `migrations/{migrationId}` | actor/action/resource/redacted summary; job state/schedule; migration version/checkpoint/lease | Actor/resource/time; status/scheduledAt; migration ID | Audit append and migration runner implemented; audit immutable; jobs bounded/retried idempotently |
| `uniqueKeys/{hash}`, `idempotencyKeys/{hash}`, `rateLimits/{hash}`, `outbox/{eventId}`, `webhookEvents/{providerEventId}` | normalized unique claim; request/result; window/counter; delivery state; verified provider event | Direct deterministic IDs; scheduled jobs query indexed | Server-only primitives/plans; TTL only where safe; no secrets or raw payment data |

Per-collection access roles and retention windows must be finalized with each module. API-facing fields are projected through DTO schemas, never raw documents.
