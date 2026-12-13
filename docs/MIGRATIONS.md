# Schema versions and migrations

Persisted documents carry integer `schemaVersion`. Validation rejects malformed documents; migrations must explicitly handle old versions and be safe to resume. The Phase 2 runner provides stable migration IDs, dry-run mode, exclusive expiring leases, checkpoints, and completion/failure state. The registry is intentionally empty until a real schema transition exists.

## Migration procedure
1. Write a versioned, deterministic migration with bounded batches and idempotent writes.
2. Test against disposable emulator fixtures, including repeat/resume and partial failure.
3. Review indexes and read/write compatibility; use expand, backfill, contract for incompatible changes.
4. Run `npm run db:migrate:dry-run` against the demo emulator, inspect planned changes, then `npm run db:migrate:emulator` locally.
5. Production migrations require separate credentials, operator approval, backups, monitoring, and a rollback/forward-fix plan. Local scripts must never target production.

Keep old readers compatible during backfills. Checkpoint after committed batches only. Never put external side effects inside a retried Firestore transaction. Do not mark a migration complete until all writes and verification have succeeded.
