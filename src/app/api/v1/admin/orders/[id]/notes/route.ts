import { NextRequest } from "next/server";
import { routeIdSchema } from "@/lib/validation/admin-api";
import { validateJson } from "@/lib/api/validate";
import { z } from "zod";
import { apiResponse } from "@/server/security/api-handler";
import { requireSessionCsrf } from "@/server/security/request-guards";
import { requirePermission } from "@/server/services/admin-auth";
import { addOrderNote } from "@/server/services/orders";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
const noteSchema = z.object({ note: z.string().trim().min(1).max(2000) }).strict();

export function POST(request: NextRequest, context: Context) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const actor = await requirePermission(request, "orders.update");
    const id = routeIdSchema.parse((await context.params).id);
    const body = await validateJson(request, noteSchema);
    return { data: await addOrderNote(actor, id, body, requestId) };
  });
}
