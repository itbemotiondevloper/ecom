"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export interface TabItem { id: string; label: string; count?: number; content: ReactNode }

export function Tabs({ items, defaultValue, className }: { items: TabItem[]; defaultValue?: string; className?: string }) {
  const [active, setActive] = useState(defaultValue ?? items[0]?.id);
  const current = items.find((item) => item.id === active) ?? items[0];
  return (
    <div className={className}>
      <div role="tablist" className="flex flex-wrap gap-1 border-b border-line">
        {items.map((item) => (
          <button
            key={item.id}
            role="tab"
            aria-selected={item.id === current?.id}
            onClick={() => setActive(item.id)}
            className={cn("-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors", item.id === current?.id ? "border-brand text-ink" : "border-transparent text-muted hover:text-ink")}
          >
            {item.label}
            {typeof item.count === "number" && <span className="rounded-full bg-surface-3 px-1.5 text-[10px] text-muted">{item.count}</span>}
          </button>
        ))}
      </div>
      <div className="pt-4">{current?.content}</div>
    </div>
  );
}

export function CursorPagination({ hasNext, onPrevious, onNext, disabled, summary }: { hasNext: boolean; onPrevious: () => void; onNext: () => void; disabled?: boolean; summary?: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
      <p className="text-xs text-muted">{summary ?? "Use the controls to move through results."}</p>
      <div className="flex items-center gap-2">
        <Button variant="secondary" size="sm" onClick={onPrevious} disabled={disabled}><ChevronLeft /> Previous</Button>
        <Button variant="secondary" size="sm" onClick={onNext} disabled={disabled || !hasNext}>Next <ChevronRight /></Button>
      </div>
    </div>
  );
}
