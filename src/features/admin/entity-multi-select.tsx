"use client";

import { useMemo, useState } from "react";
import { Check, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/form";

export type EntityOption = { id: string; label: string; sublabel?: string };

export function EntityMultiSelect({ options, value, onChange, placeholder = "Search and select…", disabled, emptyLabel = "No matches" }: {
  options: readonly EntityOption[];
  value: readonly string[];
  onChange: (ids: string[]) => void;
  placeholder?: string;
  disabled?: boolean;
  emptyLabel?: string;
}) {
  const [search, setSearch] = useState("");
  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    return options.filter((option) => !query || `${option.label} ${option.sublabel ?? ""}`.toLowerCase().includes(query));
  }, [options, search]);

  return (
    <div className={cn("space-y-2 rounded-lg border border-line bg-surface p-2", disabled && "opacity-60")}>
      {value.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {value.map((id) => {
            const option = options.find((item) => item.id === id);
            return (
              <button key={id} type="button" disabled={disabled} onClick={() => onChange(value.filter((item) => item !== id))}
                className="inline-flex items-center gap-1 rounded-md bg-brand-soft px-2 py-1 text-[11px] font-medium text-brand-ink hover:opacity-80">
                {option?.label ?? id} <span aria-hidden>×</span>
              </button>
            );
          })}
        </div>
      )}
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
        <Input value={search} disabled={disabled} onChange={(event) => setSearch(event.target.value)} placeholder={placeholder} className="h-8 pl-8 text-xs" />
      </div>
      <div className="max-h-44 space-y-0.5 overflow-y-auto rounded-md border border-line bg-surface-2 p-1">
        {visible.length === 0 ? <p className="px-2 py-3 text-center text-xs text-muted">{emptyLabel}</p> : visible.map((option) => {
          const checked = value.includes(option.id);
          return (
            <button key={option.id} type="button" disabled={disabled} onClick={() => onChange(checked ? value.filter((id) => id !== option.id) : [...value, option.id])}
              className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs hover:bg-surface">
              <span className={cn("grid size-4 shrink-0 place-items-center rounded border", checked ? "border-brand bg-brand text-white" : "border-line-strong")}>
                {checked && <Check className="size-3" />}
              </span>
              <span className="min-w-0 flex-1 truncate text-ink">{option.label}</span>
              {option.sublabel && <span className="truncate text-[10px] text-muted">{option.sublabel}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
