import { NextRequest } from "next/server";
import { z } from "zod";
import { routeIdSchema } from "@/lib/validation/admin-api";
import { validateJson } from "@/lib/api/validate";
import { apiResponse } from "@/server/security/api-handler";
import { requireSessionCsrf } from "@/server/security/request-guards";
import { requirePermission } from "@/server/services/admin-auth";
import { customerAddressWriteSchema, updateCustomerAddresses } from "@/server/services/customers";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

const addressListSchema = z.array(customerAddressWriteSchema).max(20);

export function PATCH(request: NextRequest, context: Context) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const actor = await requirePermission(request, "customers.update");
    const id = routeIdSchema.parse((await context.params).id);
    const body = await validateJson(request, addressListSchema);
    return { data: await updateCustomerAddresses(actor, id, body, requestId) };
  });
}
