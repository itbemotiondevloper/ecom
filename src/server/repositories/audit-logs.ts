import "server-only";
import { FieldValue, type Transaction } from "firebase-admin/firestore";
import { auditLogWriteSchema } from "@/server/db/schemas/operations";
import { collectionRef } from "@/server/db/firestore";

/** Append one sanitized audit event in the caller's transaction; this module exposes no update/delete operation. */
export function appendAuditLog(transaction: Transaction, input: unknown): string {
  const event = auditLogWriteSchema.parse(input);
  const reference = collectionRef("auditLogs").doc();
  transaction.create(reference, {
    ...event,
    schemaVersion: 1,
    timestamp: FieldValue.serverTimestamp(),
  });
  return reference.id;
}
