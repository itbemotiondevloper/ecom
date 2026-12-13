# Firestore indexes and query patterns

`firestore.indexes.json` is the source of deployed composite indexes. Phase 2 indexes currently cover the implemented audit, category ordering and scheduled job query shapes. Every new repository query must document its filters, sort order, cursor and expected result ceiling here and add its composite index before release. Emulator tests should exercise the query.

## Query conventions
- Restrict query fields through repository allowlists; page with stable sort plus document ID.
- Default page size is 25; hard maximum 100. Use `startAfter` cursors; never offset or fetch unbounded collections.
- Avoid arbitrary client filters and broad `in` lists. Maximum 5 approved distinct filters per generic page helper; Firestore operator constraints still apply.
- Query public content by status + locale + display/publish order; admin content by status + updatedAt. Add indexes only for actual supported query combinations.
- Query orders by customer/status and createdAt; audit by actor/resource and timestamp; jobs by status and scheduledAt; inventory by warehouse/variant. Add index definitions as those repositories are implemented.
- Monitor index usage and document reads; denormalize bounded projections for common dashboard reports. No native joins or full-text search.

## Current index coverage
See `firestore.indexes.json` for exact field direction. No index implies an unimplemented query until the feature adds and tests it. Emulator index behavior does not replace production index deployment review.
