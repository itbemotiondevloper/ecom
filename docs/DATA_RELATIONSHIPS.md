# Data relationships and transaction boundaries

```mermaid
graph TD
  Product -->|categoryIds| Category
  Product -->|brandId| Brand
  Product --> Variant
  Variant --> Inventory
  Warehouse --> Inventory
  Customer --> Order
  Order --> OrderItems
  Order --> Payment
  Order --> Shipment
  Order --> Return
  Order --> Reservation
  Product --> Review
  Product --> MediaAsset
  Content --> MediaAsset
```

Firestore stores references as IDs and immutable denormalized snapshots where a historical record must survive source edits. References do not provide joins or cascading deletion. Services validate referenced documents and permissions before writes; deletion workflows check references and choose archive, detach, or explicit migration.

## Required atomic workflows

- **Catalog creation/update:** claim/release slug and SKU uniqueness docs in the same transaction as resource writes. Unique key ID is a stable hash of namespace + normalized value; normalize with NFKC and case folding.
- **Order placement:** idempotency claim, validate prices/tax/discount on server, snapshot line/customer/address data, reserve stock and coupon quota, create order and outbox event atomically when within Firestore transaction limits. Reject or split oversized operations; never promise stock without a committed reservation.
- **Payment/refund:** persist idempotency key before provider operation; verify signed webhook, deduplicate provider event, then apply legal state transition and append transaction/audit/outbox records atomically. Provider calls occur outside Firestore transactions; use outbox/reconciliation for eventual consistency.
- **Inventory:** transactionally check `onHand - reserved`, update quantities, append movement and reservation. All affected documents must be read before writes. Cap transaction write count and implement safe chunked workflows when needed.
- **Coupon redemption:** read coupon quota and per-customer claim, then atomically increment/claim with order placement. Never trust client-calculated discount.
- **Migration:** stable migration ID and lease; checkpoint idempotent batches; record failure and resume safely. Migration definitions are code-reviewed and dry-run before execution.

Never embed unbounded arrays such as all order events or product reviews. IDs crossing trust boundaries are authorization inputs and must be checked against the authenticated actor and tenant/store scope.
