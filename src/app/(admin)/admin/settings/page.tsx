import { requireAdminPage } from "@/app/(admin)/admin/_lib/page-access";
import { PageHeader } from "@/components/ui/page-header";
import { SettingsClient } from "@/features/settings/settings-client";
import { getStoreSettings } from "@/server/services/store-settings";
import { getServerEnv } from "@/config/env";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const admin = await requireAdminPage("settings.view");
  const { settings } = await getStoreSettings();
  const env = getServerEnv();
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Administration" title="Settings" description="Store identity, currency, locale, tax display and integration readiness." />
      <SettingsClient
        initial={settings}
        canUpdate={admin.permissions.has("settings.update")}
        integrations={{
          cloudinary: Boolean(env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET),
          payments: Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET),
          shipping: Boolean(env.SHIPPING_PROVIDER && env.SHIPPING_API_KEY),
        }}
      />
    </div>
  );
}
