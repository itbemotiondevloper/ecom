"use client";

import { useRef, useState } from "react";
import { Bold, Code2, Italic, Link2, List, Pilcrow } from "lucide-react";
import { cn } from "@/lib/utils";

type Action = "paragraph" | "bold" | "italic" | "list" | "link" | "code";

const buttons: { label: string; icon: typeof Bold; action: Action }[] = [
  { label: "Paragraph", icon: Pilcrow, action: "paragraph" },
  { label: "Bold", icon: Bold, action: "bold" },
  { label: "Italic", icon: Italic, action: "italic" },
  { label: "Bullet list", icon: List, action: "list" },
  { label: "Link", icon: Link2, action: "link" },
  { label: "Code", icon: Code2, action: "code" },
];

/** Minimal markup editor. Only allow-listed inline tags are inserted by the toolbar. */
export function RichTextEditor({ value, onChange, disabled, rows = 8 }: { value: string; onChange: (value: string) => void; disabled?: boolean; rows?: number }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [preview, setPreview] = useState(false);

  function surround(prefix: string, suffix: string, placeholder: string) {
    const element = ref.current;
    if (!element || disabled) return;
    const start = element.selectionStart;
    const end = element.selectionEnd;
    const selected = value.slice(start, end) || placeholder;
    onChange(`${value.slice(0, start)}${prefix}${selected}${suffix}${value.slice(end)}`);
    requestAnimationFrame(() => {
      element.focus();
      element.setSelectionRange(start + prefix.length, start + prefix.length + selected.length);
    });
  }

  function insertLink() {
    const element = ref.current;
    if (!element || disabled) return;
    const start = element.selectionStart;
    const end = element.selectionEnd;
    const label = value.slice(start, end) || "link text";
    onChange(`${value.slice(0, start)}<a href="https://">${label}</a>${value.slice(end)}`);
  }

  function applyAction(action: Action) {
    if (action === "paragraph") surround("<p>", "</p>", "Paragraph text");
    else if (action === "bold") surround("<strong>", "</strong>", "text");
    else if (action === "italic") surround("<em>", "</em>", "text");
    else if (action === "list") surround("<ul><li>", "</li></ul>", "Item");
    else if (action === "link") insertLink();
    else surround("<code>", "</code>", "code");
  }

  return (
    <div className="overflow-hidden rounded-lg border border-line bg-surface focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/15">
      <div className="flex flex-wrap items-center gap-1 border-b border-line bg-surface-2 px-2 py-1.5">
        {buttons.map(({ label, icon: Icon, action }) => (
          <button key={label} type="button" title={label} aria-label={label} disabled={disabled} onClick={() => applyAction(action)} className="grid size-7 place-items-center rounded text-muted hover:bg-surface hover:text-ink disabled:opacity-40"><Icon className="size-3.5" /></button>
        ))}
        <button type="button" onClick={() => setPreview((current) => !current)} className={cn("ml-auto rounded px-2 py-1 text-[11px] font-medium", preview ? "bg-brand-soft text-brand-ink" : "text-muted hover:text-ink")}>{preview ? "Edit" : "Preview"}</button>
      </div>
      {preview ? (
        <div className="prose prose-sm max-w-none whitespace-pre-wrap px-3 py-2 text-sm text-ink-soft">{value || "No description yet."}</div>
      ) : (
        <textarea ref={ref} rows={rows} value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)}
          className="w-full resize-y bg-transparent px-3 py-2 font-mono text-xs leading-6 text-ink outline-none placeholder:text-muted" placeholder="Describe the product. Use the toolbar for simple formatting." />
      )}
      <p className="border-t border-line px-3 py-1.5 text-[10px] text-muted">Scripts and event handlers are rejected when saved.</p>
    </div>
  );
}
