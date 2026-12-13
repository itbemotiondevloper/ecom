import type { DatabaseMigration } from "@/server/db/migrations/runner";

// No production schema migrations exist yet. Register reviewed, versioned migrations here.
export const migrations: readonly DatabaseMigration[] = [];
