import "server-only";
import { z } from "zod";
import { documentIdSchema, firestoreTimestampSchema, persistedMetadataSchema } from "@/server/db/schemas/common";
import { inventoryMovementTypes, reservationStatuses } from "@/server/db/schemas/enums";

export const inventoryWriteSchema = z.object({ warehouseId: documentIdSchema, variantId: documentIdSchema, productId: documentIdSchema.optional(), onHandQuantity: z.number().int().min(0).max(2_000_000_000), reservedQuantity: z.number().int().min(0).max(2_000_000_000), lowStockThreshold: z.number().int().min(0).max(2_000_000_000).default(0) }).strict().superRefine((value, context) => {
  if (value.reservedQuantity > value.onHandQuantity) context.addIssue({ code: "custom", path: ["reservedQuantity"], message: "Reserved quantity cannot exceed on-hand quantity" });
});
export const inventoryDocumentSchema = inventoryWriteSchema.safeExtend(persistedMetadataSchema.shape);
export const inventoryAvailableQuantity = (onHand: number, reserved: number) => {
  if (!Number.isSafeInteger(onHand) || !Number.isSafeInteger(reserved) || onHand < 0 || reserved < 0 || reserved > onHand) {
    throw new RangeError("Inventory quantities violate stock invariants");
  }
  return onHand - reserved;
};

export const warehouseWriteSchema = z.object({
  name: z.string().trim().min(1).max(120),
  code: z.string().trim().min(1).max(40).regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/),
  line1: z.string().trim().max(300).default(""),
  city: z.string().trim().max(120).default(""),
  state: z.string().trim().max(120).default(""),
  postalCode: z.string().trim().max(30).default(""),
  country: z.string().trim().max(120).default(""),
  status: z.enum(["active", "inactive", "archived"]).default("active"),
}).strict();
export const warehouseDocumentSchema = warehouseWriteSchema.extend(persistedMetadataSchema.shape);
export const warehouseUpdateSchema = z.object({ name: z.string().trim().min(1).max(120), line1: z.string().trim().max(300).default(""), city: z.string().trim().max(120).default(""), state: z.string().trim().max(120).default(""), postalCode: z.string().trim().max(30).default(""), country: z.string().trim().max(120).default("") }).strict();

export const inventoryMovementWriteSchema = z.object({ warehouseId: documentIdSchema, variantId: documentIdSchema, movementType: z.enum(inventoryMovementTypes), quantityDelta: z.number().int().min(-2_000_000_000).max(2_000_000_000).refine((value) => value !== 0), referenceType: z.string().min(1).max(80).nullable().default(null), referenceId: documentIdSchema.nullable().default(null), reason: z.string().max(500), actorId: documentIdSchema }).strict();
export const inventoryMovementDocumentSchema = inventoryMovementWriteSchema.extend({ ...persistedMetadataSchema.shape, movedAt: firestoreTimestampSchema });
export const reservationWriteSchema = z.object({ reservationId: documentIdSchema, orderId: documentIdSchema.nullable().default(null), warehouseId: documentIdSchema, variantId: documentIdSchema, quantity: z.number().int().min(1).max(2_000_000_000), status: z.enum(reservationStatuses).default("active"), expiresAt: z.string().datetime({ offset: true }), idempotencyKeyId: documentIdSchema }).strict();
export const reservationDocumentSchema = reservationWriteSchema.omit({ expiresAt: true }).extend({ ...persistedMetadataSchema.shape, expiresAt: firestoreTimestampSchema, releasedAt: firestoreTimestampSchema.nullable().default(null), consumedAt: firestoreTimestampSchema.nullable().default(null) });
