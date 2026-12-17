import { NextRequest } from "next/server";
import { z } from "zod";
import { validateJson } from "@/lib/api/validate";
import { apiResponse } from "@/server/security/api-handler";
import { requireSessionCsrf } from "@/server/security/request-guards";
import { consumeRateLimit, requireRateLimit } from "@/server/security/rate-limit";
import { requirePermission } from "@/server/services/admin-auth";
import { createProduct, createProductSchema, listProducts } from "@/server/services/products";

export const runtime = "nodejs";
const listQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().max(1200).optional(),
  search: z.string().trim().max(120).optional(),
  status: z.enum(["draft", "scheduled", "published", "archived"]).optional(),
}).strict();

export function GET(request: NextRequest) {
  return apiResponse(request, async () => {
    await requirePermission(request, "products.view");
    const query = listQuerySchema.parse(Object.fromEntries(request.nextUrl.searchParams.entries()));
    return { data: await listProducts(query), meta: { limit: query.limit }, };
  });
}
export function POST(request: NextRequest) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const actor = await requirePermission(request, "products.create");
    requireRateLimit(await consumeRateLimit("admin.product.create", actor.uid, { limit: 30, windowSeconds: 3600 }));
    const body = await validateJson(request, createProductSchema);
    return { data: await createProduct(actor, body, requestId), status: 201 };
  });
}
