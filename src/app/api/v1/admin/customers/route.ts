import { NextRequest } from "next/server";
import { validateJson } from "@/lib/api/validate";
import { apiResponse } from "@/server/security/api-handler";
import { requireSessionCsrf } from "@/server/security/request-guards";
import { consumeRateLimit, requireRateLimit } from "@/server/security/rate-limit";
import { requirePermission } from "@/server/services/admin-auth";
import { customerCreateSchema, customerListQuerySchema, createCustomer, listCustomers } from "@/server/services/customers";

export const runtime = "nodejs";

export function GET(request: NextRequest) {
  return apiResponse(request, async () => {
    await requirePermission(request, "customers.view");
    const query = customerListQuerySchema.parse(Object.fromEntries(request.nextUrl.searchParams.entries()));
    return { data: await listCustomers(query) };
  });
}

export function POST(request: NextRequest) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const actor = await requirePermission(request, "customers.update");
    requireRateLimit(await consumeRateLimit("admin.customer.create", actor.uid, { limit: 20, windowSeconds: 3600 }));
    const body = await validateJson(request, customerCreateSchema);
    return { data: await createCustomer(actor, body, requestId), status: 201 };
  });
}
