import { z } from "zod";
import { adminStatuses } from "@/types/admin";
import { permissionKeys } from "@/server/security/permissions";

export const pageQuerySchema = z.object({ limit: z.coerce.number().int().min(1).max(100).default(25), cursor: z.string().max(1200).optional() }).strict();
export const adminListQuerySchema = pageQuerySchema.extend({ status: z.enum(adminStatuses).optional(), roleId: z.string().min(1).max(150).optional(), email: z.string().email().max(254).optional(), from: z.string().datetime().optional(), to: z.string().datetime().optional() }).strict().superRefine((value, context) => { if (value.from && value.to && value.from >= value.to) context.addIssue({ code: "custom", path: ["to"], message: "The end date must follow the start date" }); });
export const auditListQuerySchema = pageQuerySchema.extend({ actorId: z.string().min(1).max(150).optional(), action: z.string().min(1).max(120).optional(), resourceType: z.string().min(1).max(80).optional(), from: z.string().datetime().optional(), to: z.string().datetime().optional() }).strict().superRefine((value, context) => { if (value.from && value.to && value.from >= value.to) context.addIssue({ code: "custom", path: ["to"], message: "The end date must follow the start date" }); });
export const routeIdSchema = z.string().min(1).max(150).regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/);
export const rolePatchSchema = z.object({ name: z.string().trim().min(2).max(80), description: z.string().trim().max(500).default(""), permissionKeys: z.array(z.enum(permissionKeys)).max(permissionKeys.length), version: z.number().int().min(1) }).strict().superRefine((value, context) => {
  if (new Set(value.permissionKeys).size !== value.permissionKeys.length) context.addIssue({ code: "custom", path: ["permissionKeys"], message: "Permission keys must be unique" });
});
