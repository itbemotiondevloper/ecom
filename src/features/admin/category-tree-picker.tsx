"use client";

import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export type CategoryOption = {
  id: string;
  name: string;
  depth: number;
  parentName: string | null;
  status: string;
};

export function CategoryTreePicker({
  categories,
  selected,
  onChange,
  disabled,
}: {
  categories: CategoryOption[];
  selected: string[];
  onChange: (ids: string[]) => void;
  disabled?: boolean;
}) {
  const active = categories.filter((c) => c.status !== "archived");

  if (active.length === 0) {
    return <p className="text-xs text-muted py-1">No categories available. Create categories first.</p>;
  }

  function toggle(id: string) {
    if (disabled) return;
    onChange(selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id]);
  }

  return (
    <div className="max-h-56 overflow-y-auto rounded-lg border border-line bg-surface-2 p-2 space-y-0.5">
      {active.map((cat) => {
        const isSelected = selected.includes(cat.id);
        return (
          <button
            key={cat.id}
            type="button"
            disabled={disabled}
            onClick={() => toggle(cat.id)}
            className={cn(
              "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition",
              isSelected ? "bg-brand-soft text-brand-ink font-medium" : "text-ink-soft hover:bg-surface-3 hover:text-ink",
              disabled && "cursor-not-allowed opacity-50"
            )}
          >
            {/* Indent */}
            {cat.depth > 0 && (
              <span className="shrink-0 flex items-center" style={{ paddingLeft: (cat.depth - 1) * 14 }}>
                <ChevronRight className="size-3 text-muted/60 shrink-0" />
              </span>
            )}
            {/* Checkbox indicator */}
            <span className={cn("size-4 shrink-0 rounded border flex items-center justify-center transition", isSelected ? "border-brand bg-brand" : "border-line bg-surface")}>
              {isSelected && <svg className="size-2.5 text-white" fill="none" viewBox="0 0 10 10"><path d="M1.5 5l3 3 4-6" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" /></svg>}
            </span>
            <span className="truncate">{cat.name}</span>
            {cat.parentName && cat.depth > 0 && (
              <span className="ml-auto text-[11px] text-muted shrink-0">{cat.parentName}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
