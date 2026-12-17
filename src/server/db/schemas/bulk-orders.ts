import "server-only";
import { z } from "zod";
import { firestoreTimestampSchema } from "@/server/db/schemas/common";

export const bulkOrderStatuses = ["new", "reviewing", "quoted", "won", "lost"] as const;

export const bulkOrderDocumentSchema = z.object({
  companyName: z.string().max(180).default(""),
  contactName: z.string().max(180).default(""),
  email: z.string().max(254).default(""),
  phone: z.string().max(40).default(""),
  productInterests: z.string().max(2000).default(""),
  estimatedQuantity: z.number().int().min(0).max(10_000_000).default(0),
  message: z.string().max(5000).default(""),
  status: z.enum(bulkOrderStatuses).default("new"),
  notes: z.string().max(5000).default(""),
  createdAt: firestoreTimestampSchema,
  updatedAt: firestoreTimestampSchema,
}).passthrough();

export const bulkOrderUpdateSchema = z.object({
  status: z.enum(bulkOrderStatuses),
  notes: z.string().max(5000).default(""),
}).strict();
