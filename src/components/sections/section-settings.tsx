"use client";

import { useState, type ReactNode } from "react";
import type { Collection, Section } from "@/lib/types";
import { readList, writeList } from "@/lib/theme-content";
import { Icon, cn } from "@/components/ui";
import { SECTION_DEFAULTS } from "./index";
import { HIDDEN_SETTING_KEYS, TRUST_ICON_OPTIONS, fieldFor, listFieldFor, type ListColumn, type ListField } from "./builder-fields";

/**
 * Settings form for one section, shared by the merchant editor and the super admin template builder.
 * Lists (menus, slides, FAQ…) get item editors; links get a page picker.
 */

export type LinkOption = { label: string; value: string; group?: string };
export type ImageInput = (p: { value: string; label: string; onChange: (url: string) => void }) => ReactNode;
type Value = string | number | boolean;

const inputCls = "h-10 w-full rounded-control border border-control bg-surface px-3 text-sm";

export function SectionSettings({ section, onSetting, links, collections, imageInput, hide = [] }: {
  section: Section;
  onSetting: (key: string, value: Value) => void;
  links: LinkOption[];
  collections: Collection[];
  /** Upload control for images inside lists; without it a URL field is shown. */
  imageInput?: ImageInput;
  hide?: string[];
}) {
  const defaults = SECTION_DEFAULTS[section.type] ?? {};
  const keys = [...new Set([...Object.keys(defaults), ...Object.keys(section.settings)])]
    .filter((k) => !HIDDEN_SETTING_KEYS.has(k) && !hide.includes(k));
  return (
    <>
      {keys.map((key) => {
        const value = section.settings[key] ?? defaults[key] ?? "";
        const id = `f-${section.id}-${key}`;
        const list = listFieldFor(section.type, key);
        if (list) return <ListEditor key={key} id={id} field={list} rows={readList(value, key)} onChange={(r) => onSetting(key, writeList(r))} links={links} imageInput={imageInput} />;
        const f = fieldFor(section.type, key);
        if (f.kind === "toggle") {
          const on = value === true || value === "on" || value === "true";
          return (
            <label key={key} htmlFor={id} className="flex items-start gap-2.5 text-sm">
              <input id={id} type="checkbox" checked={on} onChange={(e) => onSetting(key, e.target.checked)} className="mt-0.5 size-4 accent-teal-700" />
              <span>{f.label}{f.hint && <span className="block text-xs text-muted">{f.hint}</span>}</span>
            </label>
          );
        }
        return (
          <div key={key} className="flex flex-col gap-1.5">
            <label htmlFor={id} className="text-[13px] font-medium text-ink-2">{f.label}</label>
            {f.kind === "textarea" ? (
              <textarea id={id} value={String(value)} rows={key === "body" ? 8 : 4} onChange={(e) => onSetting(key, e.target.value)} className="rounded-control border border-control px-3 py-2 text-sm" />
            ) : f.kind === "select" ? (
              <select id={id} value={String(value)} onChange={(e) => onSetting(key, e.target.value)} className={inputCls}>
                {f.options!.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            ) : f.kind === "collection" ? (
              <select id={id} value={String(value) || "all"} onChange={(e) => onSetting(key, e.target.value)} className={inputCls}>
                <option value="all">All products</option>
                {collections.map((c) => <option key={c.handle} value={c.handle}>{c.title}</option>)}
                {String(value) && String(value) !== "all" && !collections.some((c) => c.handle === String(value)) && <option value={String(value)}>{String(value)}</option>}
              </select>
            ) : f.kind === "link" ? (
              <LinkInput id={id} value={String(value)} onChange={(v) => onSetting(key, v)} links={links} />
            ) : f.kind === "number" ? (
              <input id={id} type="number" min={f.min ?? 1} max={f.max ?? 24} value={String(value)}
                onChange={(e) => onSetting(key, Math.max(f.min ?? 1, Math.min(f.max ?? 24, Number(e.target.value) || (f.min ?? 1))))} className={inputCls} />
            ) : (
              <input id={id} type="text" value={String(value)} onChange={(e) => onSetting(key, e.target.value)} className={inputCls} />
            )}
            {f.hint && <span className="text-xs text-muted">{f.hint}</span>}
          </div>
        );
      })}
    </>
  );
}

/* ------------------------------------------------------------------ link picker */
const CUSTOM = "__custom";

export function LinkInput({ id, value, onChange, links }: { id: string; value: string; onChange: (v: string) => void; links: LinkOption[] }) {
  const known = links.some((l) => l.value === value);
  const [custom, setCustom] = useState(!known && value !== "");
  const groups = [...new Set(links.map((l) => l.group ?? ""))];
  return (
    <div className="flex flex-col gap-1.5">
      <select id={id} value={custom ? CUSTOM : known ? value : ""} className={inputCls}
        onChange={(e) => { if (e.target.value === CUSTOM) { setCustom(true); return; } setCustom(false); onChange(e.target.value); }}>
        <option value="">Default</option>
        {groups.map((g) => {
          const opts = links.filter((l) => (l.group ?? "") === g).map((l) => <option key={l.value} value={l.value}>{l.label}</option>);
          return g ? <optgroup key={g} label={g}>{opts}</optgroup> : opts;
        })}
        <option value={CUSTOM}>Other address…</option>
      </select>
      {custom && <input aria-label="Link address" value={value} placeholder="https://… or /pages/…" onChange={(e) => onChange(e.target.value)} className={inputCls} />}
    </div>
  );
}

/* ------------------------------------------------------------------ list editor */
function ListEditor({ id, field, rows, onChange, links, imageInput }: {
  id: string; field: ListField; rows: string[][]; onChange: (rows: string[][]) => void; links: LinkOption[]; imageInput?: ImageInput;
}) {
  const [open, setOpen] = useState<number | null>(rows.length <= 1 ? 0 : null);
  const width = field.columns.length;
  const norm = (r: string[]) => Array.from({ length: width }, (_, i) => r[i] ?? "");
  const set = (i: number, c: number, v: string) => onChange(rows.map((r, j) => (j === i ? norm(r).map((x, k) => (k === c ? v : x)) : r)));
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= rows.length) return;
    const next = [...rows];
    [next[i], next[j]] = [next[j]!, next[i]!];
    onChange(next);
    setOpen(open === i ? j : open === j ? i : open);
  };
  const remove = (i: number) => { onChange(rows.filter((_, j) => j !== i)); setOpen(null); };
  const duplicate = (i: number) => { const next = [...rows]; next.splice(i + 1, 0, [...norm(rows[i]!)]); onChange(next); setOpen(i + 1); };
  const add = () => { onChange([...rows, Array.from({ length: width }, () => "")]); setOpen(rows.length); };
  const title = (r: string[], i: number) => r.find((c, k) => c.trim() && (field.columns[k]?.kind === "text" || field.columns[k]?.kind === "textarea"))?.slice(0, 40) || `${field.item} ${i + 1}`;

  return (
    <fieldset className="flex min-w-0 flex-col gap-2" aria-labelledby={`${id}-legend`}>
      <div className="flex items-baseline justify-between">
        <legend id={`${id}-legend`} className="text-[13px] font-medium text-ink-2">{field.label}</legend>
        <span className="text-xs text-muted">{rows.length}/{field.max}</span>
      </div>
      <ol className="flex flex-col gap-1.5">
        {rows.map((r, i) => {
          const row = norm(r);
          const isOpen = open === i;
          return (
            <li key={i} className={cn("rounded-control border", isOpen ? "border-teal-700/40 bg-teal-50/30" : "border-line")}>
              <div className="flex items-center gap-0.5 pr-1">
                <button type="button" onClick={() => setOpen(isOpen ? null : i)} aria-expanded={isOpen}
                  className="flex h-9 min-w-0 flex-1 items-center gap-1.5 truncate px-2.5 text-left text-sm">
                  <Icon name={isOpen ? "chevron-down" : "chevron-right"} size={14} className="shrink-0 text-muted" />
                  <span className="truncate">{title(row, i)}</span>
                </button>
                <MiniButton icon="chevron-up" label={`Move ${field.item.toLowerCase()} up`} disabled={i === 0} onClick={() => move(i, -1)} />
                <MiniButton icon="chevron-down" label={`Move ${field.item.toLowerCase()} down`} disabled={i === rows.length - 1} onClick={() => move(i, 1)} />
                <MiniButton icon="copy" label={`Duplicate ${field.item.toLowerCase()}`} disabled={rows.length >= field.max} onClick={() => duplicate(i)} />
                <MiniButton icon="trash" label={`Remove ${field.item.toLowerCase()}`} onClick={() => remove(i)} danger />
              </div>
              {isOpen && (
                <div className="flex flex-col gap-2.5 border-t border-line px-2.5 pb-3 pt-2.5">
                  {field.columns.map((col, c) => (
                    <Cell key={c} id={`${id}-${i}-${c}`} col={col} value={row[c]!} onChange={(v) => set(i, c, v)} links={links} imageInput={imageInput} />
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <button type="button" onClick={add} disabled={rows.length >= field.max}
        className="inline-flex h-9 items-center justify-center gap-1.5 rounded-control border border-dashed border-control text-sm font-semibold text-teal-700 hover:bg-teal-50 disabled:opacity-40">
        <Icon name="plus" size={15} /> Add {field.item.toLowerCase()}
      </button>
      {field.hint && <span className="text-xs text-muted">{field.hint}</span>}
    </fieldset>
  );
}

function Cell({ id, col, value, onChange, links, imageInput }: { id: string; col: ListColumn; value: string; onChange: (v: string) => void; links: LinkOption[]; imageInput?: ImageInput }) {
  if (col.kind === "image") {
    if (imageInput) return <div>{imageInput({ value, label: col.label, onChange })}</div>;
    return <Labelled id={id} label={col.label}><input id={id} value={value} placeholder="https://…" onChange={(e) => onChange(e.target.value)} className={inputCls} /></Labelled>;
  }
  return (
    <Labelled id={id} label={col.label}>
      {col.kind === "textarea" ? <textarea id={id} rows={3} value={value} onChange={(e) => onChange(e.target.value)} className="w-full rounded-control border border-control px-3 py-2 text-sm" />
        : col.kind === "link" ? <LinkInput id={id} value={value} onChange={onChange} links={links} />
        : col.kind === "icon" ? (
          <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={inputCls}>
            {!TRUST_ICON_OPTIONS.some(([v]) => v === value) && <option value={value}>{value || "Choose…"}</option>}
            {TRUST_ICON_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        ) : <input id={id} value={value} placeholder={col.placeholder} onChange={(e) => onChange(e.target.value)} className={inputCls} />}
    </Labelled>
  );
}

function Labelled({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return <div className="flex flex-col gap-1"><label htmlFor={id} className="text-xs font-medium text-muted">{label}</label>{children}</div>;
}

function MiniButton({ icon, label, onClick, disabled, danger }: { icon: "chevron-up" | "chevron-down" | "copy" | "trash"; label: string; onClick: () => void; disabled?: boolean; danger?: boolean }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick}
      className={cn("flex size-7 items-center justify-center rounded text-muted disabled:opacity-30", danger ? "hover:text-bad" : "hover:text-ink")}>
      <Icon name={icon} size={14} />
    </button>
  );
}
