import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const badgeVariants = cva("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-4", {
  variants: {
    variant: {
      neutral: "border-line bg-surface-2 text-ink-soft",
      brand: "border-brand/20 bg-brand-soft text-brand-ink",
      success: "border-success/20 bg-success-soft text-success",
      warning: "border-warning/20 bg-warning-soft text-warning",
      danger: "border-danger/20 bg-danger-soft text-danger",
      info: "border-info/20 bg-info-soft text-info",
      outline: "border-line-strong bg-transparent text-ink-soft",
    },
  },
  defaultVariants: { variant: "neutral" },
});

const statusMap: Record<string, VariantProps<typeof badgeVariants>["variant"]> = {
  active: "success", published: "success", completed: "success", paid: "success", delivered: "success", fulfilled: "success", uploaded: "success",
  draft: "neutral", invited: "info", pending: "warning", scheduled: "info", processing: "info", confirmed: "info", shipped: "info", authorized: "info", confirmed_collected: "success",
  archived: "neutral", inactive: "neutral", disabled: "neutral", suspended: "danger", cancelled: "danger", failed: "danger", refunded: "danger", rejected: "danger", out_of_stock: "danger",
  low_stock: "warning", cod_due: "warning", partial: "warning", active_deal: "brand",
};

export function Badge({ className, variant, ...props }: ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const normalized = status.toLowerCase().replaceAll(" ", "_");
  const label = status.replaceAll("_", " ");
  return <Badge variant={statusMap[normalized] ?? "neutral"} className={cn("capitalize", className)}>{label}</Badge>;
}
