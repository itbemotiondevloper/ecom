import "server-only";
import { Timestamp } from "firebase-admin/firestore";
import { z } from "zod";

export const schemaVersion = 1;
export const documentIdSchema = z.string().min(1).max(150).regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/);
export const actorIdSchema = documentIdSchema;
export const firestoreTimestampSchema = z.custom<Timestamp>(
  (value) => value instanceof Timestamp,
  { message: "Expected a Firestore Timestamp" },
);

export const persistedMetadataSchema = z.object({
  schemaVersion: z.number().int().min(1).default(schemaVersion),
  createdAt: firestoreTimestampSchema,
  updatedAt: firestoreTimestampSchema,
  createdBy: actorIdSchema,
  updatedBy: actorIdSchema,
  deletedAt: firestoreTimestampSchema.nullable().optional(),
  deletedBy: actorIdSchema.nullable().optional(),
});

export const slugSchema = z.string().min(1).max(120).regex(/^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*$/u);
export const boundedStringArray = (max: number) => z.array(z.string().trim().min(1).max(120)).max(max);

export type PersistedMetadata = z.infer<typeof persistedMetadataSchema>;
