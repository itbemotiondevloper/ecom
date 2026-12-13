import "server-only";
import { z } from "zod";
import { persistedMetadataSchema } from "@/server/db/schemas/common";
import { currencyCodeSchema } from "@/server/db/schemas/money";

const timeZoneSchema = z.string().min(1).max(100).refine((value) => {
  try { new Intl.DateTimeFormat("en", { timeZone: value }); return true; } catch { return false; }
}, "Use a valid IANA timezone");

export const storeSettingsWriteSchema = z.object({ defaultCurrency: currencyCodeSchema, timeZone: timeZoneSchema, locale: z.string().min(2).max(35), taxDisplayMode: z.enum(["inclusive", "exclusive"]), storeName: z.string().trim().min(1).max(180) }).strict();
export const storeSettingsDocumentSchema = storeSettingsWriteSchema.extend(persistedMetadataSchema.shape);
