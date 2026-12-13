# Business invariants

These rules guide future services; modules are not implemented solely because a rule is documented.

- Catalog prices use non-negative safe integer minor units and explicit ISO currency codes. Active variants under one product share a currency; selling price cannot exceed MRP. Product price ranges derive from active variants.
- Variant combinations cannot repeat an attribute. SKUs, slugs and coupon codes use transaction-safe unique claims.
- Available inventory is on-hand minus reserved and cannot be negative. Every adjustment has a signed stock movement and actor/reason.
- Order line, tax, discount, shipping, address, currency and product labels are immutable snapshots captured at placement. Later corrections are explicit events/adjustments.
- Coupon windows, eligibility, usage limits and discount values are validated server-side and consumed atomically with order placement.
- Payment and refund transitions are idempotent and driven by verified provider events; client status is never authoritative.
- Content has explicit draft/scheduled/published/archive states and server-derived publication time. Executable HTML is rejected; rendered HTML must be sanitized.
- Every privileged mutation checks permission server-side, validates tenant/store scope, records an audit event and uses request IDs. Access is denied when authorization cannot be proven.
