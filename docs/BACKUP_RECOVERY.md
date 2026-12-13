# Backup and recovery plan

Production backup/restore is planned, not configured in Phase 2. Before launch, select Firebase/Google Cloud export schedules and retention, destination project/bucket, encryption, operator roles, recovery objectives, and alerting. Exports must be isolated from public access and periodically restore-tested into a separate non-production project.

Back up Firestore data and index/configuration artifacts. Preserve immutable financial/order snapshots and audit records under approved retention policy. Cloudinary media requires a separate asset/metadata recovery plan; a Firestore export does not back up media binaries.

Recovery runbook must verify project identity, freeze writes or use a controlled maintenance window, restore to an isolated target first, validate document counts/schema versions/references/indexes, reconcile payment/shipping providers, then approve traffic restoration. Record operator, time, source export, checks, and exceptions. No automated destructive restore command is provided by this phase.
