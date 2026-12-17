import "server-only";
import { z } from "zod";
import { actorIdSchema, documentIdSchema, firestoreTimestampSchema, schemaVersion } from "@/server/db/schemas/common";
import { permissionKeys } from "@/server/security/permissions";
import { adminStatuses } from "@/types/admin";

export { adminStatuses };
export const adminUserDocumentSchema = z.object({
  schemaVersion: z.number().int().min(1).default(schemaVersion),
  authUid: documentIdSchema,
  email: z.string().email().max(254),
  normalizedEmail: z.string().email().max(254),
  displayName: z.string().trim().min(1).max(120),
  phoneNumber: z.string().trim().min(3).max(32).optional(),
  avatarAssetId: documentIdSchema.optional(),
  status: z.enum(adminStatuses),
  passwordHash: z.string().min(32).max(400).optional(),
  roleIds: z.array(documentIdSchema).max(10),
  lastLoginAt: firestoreTimestampSchema.nullable(),
  securityVersion: z.number().int().min(1),
  createdAt: firestoreTimestampSchema,
  updatedAt: firestoreTimestampSchema,
  createdBy: actorIdSchema,
  updatedBy: actorIdSchema,
}).strict();

export const adminRoleDocumentSchema = z.object({
  schemaVersion: z.number().int().min(1).default(schemaVersion),
  name: z.string().trim().min(2).max(80),
  normalizedName: z.string().trim().min(2).max(80),
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(80),
  description: z.string().trim().max(500),
  permissionKeys: z.array(z.enum(permissionKeys)).max(permissionKeys.length),
  status: z.enum(["active", "inactive"]),
  isSystemRole: z.boolean(),
  version: z.number().int().min(1),
  createdAt: firestoreTimestampSchema,
  updatedAt: firestoreTimestampSchema,
  createdBy: actorIdSchema,
  updatedBy: actorIdSchema,
}).strict().superRefine((role, context) => {
  if (new Set(role.permissionKeys).size !== role.permissionKeys.length) context.addIssue({ code: "custom", path: ["permissionKeys"], message: "Permission keys must be unique" });
});

export const adminSessionDocumentSchema = z.object({
  schemaVersion: z.number().int().min(1).default(schemaVersion),
  uid: documentIdSchema,
  securityVersion: z.number().int().min(1),
  status: z.enum(["active", "revoked"]),
  expiresAt: firestoreTimestampSchema,
  createdAt: firestoreTimestampSchema,
  updatedAt: firestoreTimestampSchema,
  createdBy: actorIdSchema,
  updatedBy: actorIdSchema,
}).strict();

export const adminRoleInputSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(500).default(""),
  permissionKeys: z.array(z.enum(permissionKeys)).max(permissionKeys.length),
}).strict().superRefine((value, context) => {
  if (new Set(value.permissionKeys).size !== value.permissionKeys.length) context.addIssue({ code: "custom", path: ["permissionKeys"], message: "Permission keys must be unique" });
});

export const adminUserInviteSchema = z.object({
  email: z.string().trim().email().max(254),
  displayName: z.string().trim().min(1).max(120),
  roleIds: z.array(documentIdSchema).max(10),
}).strict().superRefine((value, context) => {
  if (new Set(value.roleIds).size !== value.roleIds.length) context.addIssue({ code: "custom", path: ["roleIds"], message: "Role IDs must be unique" });
});

export const adminUserPatchSchema = z.object({ displayName: z.string().trim().min(1).max(120), phoneNumber: z.string().trim().min(3).max(32).optional() }).strict();
export const adminStatusSchema = z.enum(adminStatuses);
