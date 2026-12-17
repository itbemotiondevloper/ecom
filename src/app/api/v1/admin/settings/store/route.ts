import { NextRequest } from "next/server";
import { validateJson } from "@/lib/api/validate";
import { apiResponse } from "@/server/security/api-handler";
import { requireSessionCsrf } from "@/server/security/request-guards";
import { consumeRateLimit, requireRateLimit } from "@/server/security/rate-limit";
import { requirePermission } from "@/server/services/admin-auth";
import { storeSettingsWriteSchema } from "@/server/db/schemas/configuration";
import { getStoreSettings, updateStoreSettings } from "@/server/services/store-settings";

export const runtime = "nodejs";

export function GET(request: NextRequest) {
  return apiResponse(request, async () => {
    await requirePermission(request, "settings.view");
    return { data: await getStoreSettings() };
  });
}

export function PUT(request: NextRequest) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const actor = await requirePermission(request, "settings.update");
    requireRateLimit(await consumeRateLimit("admin.settings.update", actor.uid, { limit: 60, windowSeconds: 3600 }));
    const body = await validateJson(request, storeSettingsWriteSchema);
    return { data: await updateStoreSettings(actor, body, requestId) };
  });
}
