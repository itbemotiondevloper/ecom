import { requireAdminPage } from "@/app/(admin)/admin/_lib/page-access";
import { PageHeader } from "@/components/ui/page-header";
import { PaymentsClient } from "@/features/payments/payments-client";
import { getPaymentSummary, paymentGatewayStatus } from "@/server/services/payments";

export const dynamic = "force-dynamic";

export default async function PaymentsPage() {
  await requireAdminPage("payments.view");
  const [summary, gateway] = await Promise.all([getPaymentSummary(), Promise.resolve(paymentGatewayStatus())]);
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Finance & shipping" title="Payments" description="Gateway transactions, payment state and refund requests. Read-only in the admin." />
      <PaymentsClient gatewayEnabled={gateway.configured} summary={summary} />
    </div>
  );
}
