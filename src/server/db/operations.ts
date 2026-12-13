import "server-only";
import type { Transaction, WriteBatch } from "firebase-admin/firestore";
import { getDatabase } from "@/server/db/firestore";

export async function runDatabaseTransaction<T>(operation: (transaction: Transaction) => Promise<T>, maxAttempts = 5): Promise<T> {
  if (!Number.isSafeInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 10) throw new RangeError("Transaction attempts must be between 1 and 10");
  return getDatabase().runTransaction(operation, { maxAttempts });
}

/** The callback must stay within Firestore's 500 write-operation batch limit. */
export async function commitDatabaseBatch(operation: (batch: WriteBatch) => void): Promise<void> {
  const batch = getDatabase().batch();
  operation(batch);
  await batch.commit();
}
