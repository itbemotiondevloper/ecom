import { NextRequest } from "next/server";
import { routeIdSchema } from "@/lib/validation/admin-api";
import { validateJson } from "@/lib/api/validate";
import { apiResponse } from "@/server/security/api-handler";
import { requireSessionCsrf } from "@/server/security/request-guards";
import { requirePermission } from "@/server/services/admin-auth";
import { mediaUpdateSchema } from "@/server/db/schemas/media";
import { archiveMedia, updateMedia } from "@/server/services/media-library";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

export function PATCH(request: NextRequest, context: Context) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const actor = await requirePermission(request, "media.update");
    const id = routeIdSchema.parse((await context.params).id);
    const body = await validateJson(request, mediaUpdateSchema);
    return { data: await updateMedia(actor.uid, id, body, requestId) };
  });
}

export function DELETE(request: NextRequest, context: Context) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const actor = await requirePermission(request, "media.delete");
    const id = routeIdSchema.parse((await context.params).id);
    await archiveMedia(actor.uid, id, requestId);
    return { data: { id, archived: true } };
  });
}
