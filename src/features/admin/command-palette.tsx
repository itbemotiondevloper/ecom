"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, LogOut, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { allNavItems, visibleGroups } from "@/features/admin/navigation";
import type { AdminShellUser } from "@/features/admin/admin-shell";

interface Command { id: string; label: string; description?: string; group: string; href?: string; action?: "signout" }

export function CommandPalette({ open, onClose, admin, onSignOut }: { open: boolean; onClose: () => void; admin: AdminShellUser; onSignOut: () => void }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const commands = useMemo<Command[]>(() => {
    const groups = visibleGroups(admin.permissions);
    const nav = groups.flatMap((group) => group.items.map((item) => ({ id: item.href, label: item.label, description: item.description, group: group.label, href: item.href })));
    const actions: Command[] = [{ id: "signout", label: "Sign out", group: "Account", action: "signout" }];
    return [...nav, ...actions];
  }, [admin.permissions]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return commands;
    return commands.filter((command) => `${command.label} ${command.description ?? ""} ${command.group}`.toLowerCase().includes(term));
  }, [commands, query]);

  useEffect(() => {
    if (!open) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setQuery(""); // Reset the search when the palette opens.
    setActive(0);
    const timeout = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(timeout);
  }, [open]);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setActive(0); }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowDown") { event.preventDefault(); setActive((value) => Math.min(value + 1, Math.max(0, filtered.length - 1))); }
      if (event.key === "ArrowUp") { event.preventDefault(); setActive((value) => Math.max(0, value - 1)); }
      if (event.key === "Enter") {
        const selected = filtered[active];
        if (!selected) return;
        event.preventDefault();
        onClose();
        if (selected.href) router.push(selected.href);
        if (selected.action === "signout") onSignOut();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, filtered, active, onClose, onSignOut, router]);

  if (!open) return null;

  const grouped = filtered.reduce<Record<string, Command[]>>((acc, command) => { (acc[command.group] ??= []).push(command); return acc; }, {});
  let flatIndex = -1;

  return (
    <div className="fixed inset-0 z-[80] flex items-start justify-center bg-slate-950/45 px-4 pt-[12vh] backdrop-blur-[1px]" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label="Command palette" className="animate-scale-in w-full max-w-xl overflow-hidden rounded-xl border border-line bg-surface shadow-pop">
        <div className="flex items-center gap-2.5 border-b border-line px-4">
          <Search className="size-4 text-muted" />
          <input ref={inputRef} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search pages and actions…" className="h-12 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-muted" />
          <kbd className="rounded border border-line bg-surface-2 px-1.5 py-0.5 text-[10px] text-muted">ESC</kbd>
        </div>
        <div className="max-h-[52vh] overflow-y-auto p-2">
          {filtered.length === 0 && <p className="px-3 py-8 text-center text-sm text-muted">No matching pages or actions.</p>}
          {Object.entries(grouped).map(([group, items]) => (
            <div key={group} className="mb-1">
              <p className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">{group}</p>
              {items.map((command) => {
                flatIndex += 1;
                const index = flatIndex;
                return (
                  <button
                    key={command.id}
                    type="button"
                    onMouseEnter={() => setActive(index)}
                    onClick={() => { onClose(); if (command.href) router.push(command.href); if (command.action === "signout") onSignOut(); }}
                    className={cn("flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors", index === active ? "bg-brand-soft text-brand-ink" : "text-ink-soft hover:bg-surface-2")}
                  >
                    {command.action === "signout" ? <LogOut className="size-4 text-muted" /> : <ArrowRight className="size-4 text-muted" />}
                    <span className="flex-1"><span className="block font-medium">{command.label}</span>{command.description && <span className="block text-[11px] text-muted">{command.description}</span>}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <div className="flex items-center gap-3 border-t border-line bg-surface-2 px-4 py-2 text-[10px] text-muted">
          <span>↑↓ navigate</span><span>↵ open</span><span>esc close</span>
          <span className="ml-auto">{allNavItems().length} destinations</span>
        </div>
      </div>
    </div>
  );
}
