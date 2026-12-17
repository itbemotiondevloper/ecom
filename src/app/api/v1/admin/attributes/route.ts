import { NextRequest } from "next/server";
import { attributeWriteSchema } from "@/server/db/schemas/catalog";
import { taxonomyListQuerySchema, listTaxonomy, createTaxonomy } from "@/server/services/catalog-taxonomy";
import { validateJson } from "@/lib/api/validate";
import { apiResponse } from "@/server/security/api-handler";
import { requireSessionCsrf } from "@/server/security/request-guards";
import { requirePermission } from "@/server/services/admin-auth";

export const runtime = "nodejs";

export function GET(request: NextRequest) {
  return apiResponse(request, async () => {
    await requirePermission(request, "products.view");
    const query = taxonomyListQuerySchema.parse(Object.fromEntries(request.nextUrl.searchParams.entries()));
    return { data: await listTaxonomy("attributes", query) };
  });
}

export function POST(request: NextRequest) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const actor = await requirePermission(request, "attributes.manage");
    const body = await validateJson(request, attributeWriteSchema);
    return { data: await createTaxonomy("attributes", actor, body, requestId), status: 201 };
  });
}
