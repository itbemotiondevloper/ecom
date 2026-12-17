import { NextRequest } from "next/server";
import { brandWriteSchema } from "@/server/db/schemas/catalog";
import { taxonomyListQuerySchema } from "@/server/services/catalog-taxonomy";
import { validateJson } from "@/lib/api/validate";
import { apiResponse } from "@/server/security/api-handler";
import { requireSessionCsrf } from "@/server/security/request-guards";
import { requirePermission } from "@/server/services/admin-auth";
import { listTaxonomy, createTaxonomy } from "@/server/services/catalog-taxonomy";
export const runtime = "nodejs";
export function GET(request: NextRequest) { return apiResponse(request, async () => { await requirePermission(request, "brands.manage"); const query = taxonomyListQuerySchema.parse(Object.fromEntries(request.nextUrl.searchParams.entries())); return { data: await listTaxonomy("brands", query) }; }); }
export function POST(request: NextRequest) { return apiResponse(request, async (requestId) => { requireSessionCsrf(request); const actor = await requirePermission(request, "brands.manage"); const body = await validateJson(request, brandWriteSchema); return { data: await createTaxonomy("brands", actor, body, requestId), status: 201 }; }); }
