import { PageHeader } from "@/components/ui/page-header";
import { CartView } from "@/features/storefront/cart";

export const dynamic = "force-dynamic";

export default function CartPage() {
  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Checkout" title="Your cart" description="Review your items and complete your order." />
      <CartView />
    </div>
  );
}
