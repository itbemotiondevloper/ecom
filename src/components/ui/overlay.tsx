"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

function useMounted() {
  const [mounted, setMounted] = useState(false);
  // Portals require a client-only mount pass.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setMounted(true), []);
  return mounted;
}

function useDismiss(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = previous; };
  }, [open, onClose]);
}

export function Dialog({ open, onClose, title, description, children, footer, size = "md" }: {
  open: boolean; onClose: () => void; title: string; description?: string; children: ReactNode; footer?: ReactNode; size?: "sm" | "md" | "lg" | "xl";
}) {
  const mounted = useMounted();
  const titleId = useId();
  useDismiss(open, onClose);
  if (!mounted || !open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-slate-950/45 p-4 py-[6vh] backdrop-blur-[1px]" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} className={cn("animate-scale-in w-full rounded-xl border border-line bg-surface shadow-pop", size === "sm" ? "max-w-md" : size === "lg" ? "max-w-3xl" : size === "xl" ? "max-w-5xl" : "max-w-xl")}>
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div><h2 id={titleId} className="text-base font-semibold text-ink">{title}</h2>{description && <p className="mt-0.5 text-sm text-muted">{description}</p>}</div>
          <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close dialog"><X /></Button>
        </div>
        <div className="max-h-[68vh] overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-surface-2 px-5 py-3">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function Sheet({ open, onClose, title, description, children, footer, side = "right", width = "md" }: {
  open: boolean; onClose: () => void; title: string; description?: string; children: ReactNode; footer?: ReactNode; side?: "right" | "left"; width?: "sm" | "md" | "lg";
}) {
  const mounted = useMounted();
  const titleId = useId();
  useDismiss(open, onClose);
  if (!mounted || !open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[70] flex bg-slate-950/45 backdrop-blur-[1px]" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} className={cn("animate-slide-in flex h-full flex-col border-line bg-surface shadow-pop", side === "right" ? "ml-auto border-l" : "mr-auto border-r", width === "sm" ? "w-full max-w-sm" : width === "lg" ? "w-full max-w-2xl" : "w-full max-w-lg")}>
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div><h2 id={titleId} className="text-base font-semibold text-ink">{title}</h2>{description && <p className="mt-0.5 text-sm text-muted">{description}</p>}</div>
          <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close panel"><X /></Button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-surface-2 px-5 py-3">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function DropdownMenu({ trigger, children, align = "end", className }: { trigger: ReactNode; children: ReactNode | ((close: () => void) => ReactNode); align?: "start" | "end"; className?: string }) {
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => { if (container.current && !container.current.contains(event.target as Node)) setOpen(false); };
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onPointer); document.removeEventListener("keydown", onKey); };
  }, [open]);
  return (
    <div ref={container} className="relative inline-flex">
      <button type="button" onClick={() => setOpen((value) => !value)} aria-haspopup="menu" aria-expanded={open} className="inline-flex">{trigger}</button>
      {open && (
        <div role="menu" className={cn("animate-fade-in absolute top-[calc(100%+6px)] z-50 min-w-48 rounded-lg border border-line bg-surface p-1 shadow-pop", align === "end" ? "right-0" : "left-0", className)}>
          {typeof children === "function" ? children(() => setOpen(false)) : <div onClick={() => setOpen(false)}>{children}</div>}
        </div>
      )}
    </div>
  );
}

export function MenuItem({ children, onSelect, variant = "default", disabled }: { children: ReactNode; onSelect?: () => void; variant?: "default" | "danger"; disabled?: boolean }) {
  return (
    <button type="button" role="menuitem" disabled={disabled} onClick={onSelect} className={cn("flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors disabled:pointer-events-none disabled:opacity-50", variant === "danger" ? "text-danger hover:bg-danger-soft" : "text-ink-soft hover:bg-surface-2 hover:text-ink")}>{children}</button>
  );
}

export function MenuSeparator() {
  return <div className="my-1 h-px bg-line" role="separator" />;
}
