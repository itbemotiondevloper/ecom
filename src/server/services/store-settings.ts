import "server-only";
import { FieldValue } from "firebase-admin/firestore";
import { z } from "zod";
import { AppError } from "@/lib/api/errors";
import { getDatabase } from "@/server/db/firestore";
import { storeSettingsDocumentSchema, storeSettingsWriteSchema } from "@/server/db/schemas/configuration";
import { appendAuditLog } from "@/server/repositories/audit-logs";
import type { CurrentAdmin } from "@/server/services/admin-auth";

export type StoreSettingsWrite = z.infer<typeof storeSettingsWriteSchema>;

export const fallbackStoreSettings: StoreSettingsWrite = {
  storeName: "BeMotion Commerce",
  defaultCurrency: "INR",
  timeZone: "Asia/Kolkata",
  locale: "en-IN",
  taxDisplayMode: "inclusive",
};

export async function getStoreSettings(): Promise<{ settings: StoreSettingsWrite; configured: boolean; updatedAt: string | null }> {
  const snapshot = await getDatabase().collection("settings").doc("store").get();
  if (!snapshot.exists) return { settings: fallbackStoreSettings, configured: false, updatedAt: null };
  const parsed = storeSettingsDocumentSchema.safeParse(snapshot.data());
  if (!parsed.success) throw new AppError("INTERNAL_ERROR", "Store settings are invalid", 500);
  const { createdAt: _createdAt, updatedAt, ...settings } = parsed.data;
  void _createdAt;
  return { settings, configured: true, updatedAt: updatedAt.toDate().toISOString() };
}

export async function getStoreCurrency(): Promise<string> {
  try {
    return (await getStoreSettings()).settings.defaultCurrency;
  } catch {
    return fallbackStoreSettings.defaultCurrency;
  }
}

export async function updateStoreSettings(actor: CurrentAdmin, input: unknown, requestId: string) {
  const parsed = storeSettingsWriteSchema.parse(input);
  const ref = getDatabase().collection("settings").doc("store");
  await getDatabase().runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (snapshot.exists) {
      transaction.update(ref, { ...parsed, updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid });
    } else {
      transaction.create(ref, {
        ...parsed,
        schemaVersion: 1,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        createdBy: actor.uid,
        updatedBy: actor.uid,
      });
    }
    appendAuditLog(transaction, { actorId: actor.uid, actorType: "admin", action: "settings.store.updated", resourceType: "settings", resourceId: "store", requestId, changeSummary: { changedFields: Object.keys(parsed) }, metadata: {} });
  });
  return getStoreSettings();
}
