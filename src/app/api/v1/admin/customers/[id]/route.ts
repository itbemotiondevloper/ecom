import { NextRequest } from "next/server";
import { routeIdSchema } from "@/lib/validation/admin-api";
import { validateJson } from "@/lib/api/validate";
import { apiResponse } from "@/server/security/api-handler";
import { requireSessionCsrf } from "@/server/security/request-guards";
import { requirePermission } from "@/server/services/admin-auth";
import { customerUpdateSchema, getCustomer, updateCustomer } from "@/server/services/customers";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

export function GET(request: NextRequest, context: Context) {
  return apiResponse(request, async () => {
    await requirePermission(request, "customers.view");
    const id = routeIdSchema.parse((await context.params).id);
    const history = request.nextUrl.searchParams.get("history") === "1";
    return { data: await getCustomer(id, { includeHistory: history }) };
  });
}

export function PATCH(request: NextRequest, context: Context) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const actor = await requirePermission(request, "customers.update");
    const id = routeIdSchema.parse((await context.params).id);
    const body = await validateJson(request, customerUpdateSchema);
    return { data: await updateCustomer(actor, id, body, requestId) };
  });
}
