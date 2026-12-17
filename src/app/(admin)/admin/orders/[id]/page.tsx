import Link from "next/link";
import { ArrowLeft, Package } from "lucide-react";
import { requireAdminPage } from "@/app/(admin)/admin/_lib/page-access";
import { getOrder } from "@/server/services/orders";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { Table, TBody, TD, TH, THead, TR, TableWrapper } from "@/components/ui/table";
import { OrderActions } from "@/features/orders/order-actions";
import { formatCurrency, formatDate } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdminPage("orders.view");
  const { id } = await params;
  const { order, events } = await getOrder(id);
  const address = order.shippingAddress;
  const canUpdate = admin.permissions.has("orders.update");
  const canCancel = admin.permissions.has("orders.cancel");

  return (
    <div className="space-y-5">
      <Link href="/admin/orders" className="inline-flex items-center gap-1 text-xs text-muted hover:text-ink"><ArrowLeft className="size-3.5" /> Back to orders</Link>
      <PageHeader
        eyebrow="Order"
        title={order.orderNumber || id}
        description={`Placed ${formatDate(order.createdAt, true)} · ${order.customerName || order.customerEmail || "Guest"}`}
        actions={<div className="flex flex-wrap items-center gap-2"><StatusBadge status={order.status} /><StatusBadge status={order.paymentStatus} /><StatusBadge status={order.fulfillmentStatus} /></div>}
      />

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card>
            <CardHeader><div><CardTitle>Items</CardTitle><p className="text-xs text-muted">{order.items.length} line item{order.items.length === 1 ? "" : "s"}</p></div></CardHeader>
            {order.items.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-6 py-10 text-center text-sm text-muted"><Package className="size-5" /> No line items were recorded for this order.</div>
            ) : (
              <TableWrapper>
                <Table className="min-w-[560px]">
                  <THead><TR><TH>Product</TH><TH>SKU</TH><TH className="text-right">Qty</TH><TH className="text-right">Unit price</TH><TH className="text-right">Line total</TH></TR></THead>
                  <TBody>
                    {order.items.map((item, index) => (
                      <TR key={`${item.variantId || item.productId || "item"}-${index}`}>
                        <TD className="font-medium text-ink">{item.name || "Unnamed product"}</TD>
                        <TD className="text-xs text-muted">{item.sku || "—"}</TD>
                        <TD className="text-right tabular-nums">{item.quantity}</TD>
                        <TD className="text-right tabular-nums">{formatCurrency(item.unitPriceMinor, item.currency, { maximumFractionDigits: 2 })}</TD>
                        <TD className="text-right font-medium text-ink tabular-nums">{formatCurrency(item.lineTotalMinor, item.currency, { maximumFractionDigits: 2 })}</TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              </TableWrapper>
            )}
            <div className="border-t border-line px-5 py-4">
              <dl className="ml-auto max-w-xs space-y-1.5 text-sm">
                <div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd className="tabular-nums">{formatCurrency(order.subtotalMinor, order.currency, { maximumFractionDigits: 2 })}</dd></div>
                <div className="flex justify-between"><dt className="text-muted">Discount</dt><dd className="tabular-nums">−{formatCurrency(order.discountMinor, order.currency, { maximumFractionDigits: 2 })}</dd></div>
                <div className="flex justify-between"><dt className="text-muted">Shipping</dt><dd className="tabular-nums">{formatCurrency(order.shippingMinor, order.currency, { maximumFractionDigits: 2 })}</dd></div>
                <div className="flex justify-between"><dt className="text-muted">Tax</dt><dd className="tabular-nums">{formatCurrency(order.taxMinor, order.currency, { maximumFractionDigits: 2 })}</dd></div>
                <div className="flex justify-between border-t border-line pt-1.5 font-semibold text-ink"><dt>Total</dt><dd className="tabular-nums">{formatCurrency(order.totalMinor, order.currency, { maximumFractionDigits: 2 })}</dd></div>
              </dl>
            </div>
          </Card>

          <Card>
            <CardHeader><CardTitle>Timeline</CardTitle></CardHeader>
            <CardContent>
              {events.length === 0 ? <p className="text-sm text-muted">No recorded events yet.</p> : (
                <ol className="space-y-3">
                  {events.map((event) => (
                    <li key={event.id} className="flex gap-3 text-sm">
                      <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brand" />
                      <div>
                        <p className="font-medium capitalize text-ink">{event.type.replaceAll("_", " ")}{event.toStatus ? ` · ${event.toStatus.replaceAll("_", " ")}` : ""}</p>
                        {event.note && <p className="text-xs text-ink-soft">{event.note}</p>}
                        <p className="text-[11px] text-muted">{formatDate(event.createdAt, true)} · actor {event.actorId.slice(0, 8)}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <OrderActions orderId={id} status={order.status} canUpdate={canUpdate} canCancel={canCancel} />
          <Card>
            <CardHeader><CardTitle>Customer</CardTitle></CardHeader>
            <CardContent className="space-y-1 text-sm">
              <p className="font-medium text-ink">{order.customerName || address?.fullName || "Guest"}</p>
              <p className="text-muted">{order.customerEmail || "No email"}</p>
              {order.customerId && <p className="break-all text-[11px] text-muted">Customer ID: {order.customerId}</p>}
              <p className="text-xs text-muted">Payment method: {order.paymentMethod ?? "—"}</p>
              {order.couponCode && <p className="text-xs text-muted">Coupon: {order.couponCode}</p>}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Shipping address</CardTitle></CardHeader>
            <CardContent className="space-y-0.5 text-sm text-ink-soft">
              {address && (address.line1 || address.city) ? (
                <>
                  <p className="font-medium text-ink">{address.fullName}</p>
                  <p>{address.line1}</p>
                  {address.line2 && <p>{address.line2}</p>}
                  <p>{[address.city, address.state, address.postalCode].filter(Boolean).join(", ")}</p>
                  <p>{address.country}</p>
                  <p className="pt-1 text-xs text-muted">{address.phone}</p>
                </>
              ) : <p className="text-muted">No shipping address recorded.</p>}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Internal notes</CardTitle></CardHeader>
            <CardContent>
              {order.internalNotes ? <pre className="whitespace-pre-wrap break-words font-sans text-xs text-ink-soft">{order.internalNotes}</pre> : <p className="text-sm text-muted">No internal notes.</p>}
            </CardContent>
          </Card>
          {canUpdate && <Link href="/admin/orders" className="inline-flex h-8 items-center justify-center rounded-lg border border-line bg-surface px-3 text-xs font-medium text-ink hover:bg-surface-2">Back to all orders</Link>}
        </div>
      </div>
    </div>
  );
}
