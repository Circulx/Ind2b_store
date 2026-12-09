"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Section, SectionType, StoreCategory, ThemeTokens } from "@/lib/types";
import {
  SECTION_DEFAULTS, SECTION_LABELS, SECTION_REQUIRES_APP, SectionView, themeStyle, type SectionContext,
} from "@/components/sections";
import { Button, Icon, cn, type IconName } from "@/components/ui";
import { createTemplateAction, updateTemplateAction, type TemplateSaveState } from "@/actions/superadmin-portal";
import type { TemplateDraft } from "./template-draft";

type Draft = TemplateDraft;
type Device = "desktop" | "tablet" | "phone";
const WIDTHS: Record<Device, number> = { desktop: 1280, tablet: 820, phone: 390 };
const CATEGORIES: { id: StoreCategory; label: string }[] = [
  { id: "fashion", label: "Fashion" }, { id: "electronics", label: "Electronics" }, { id: "grocery", label: "Grocery" },
  { id: "beauty", label: "Beauty" }, { id: "home", label: "Home" }, { id: "food", label: "Food" },
  { id: "b2b", label: "B2B" }, { id: "other", label: "Other" },
];

const FIELDS: Record<string, { label: string; kind: "text" | "textarea" | "number" | "select"; options?: [string, string][]; hint?: string }> = {
  text: { label: "Text", kind: "text" },
  menu: { label: "Menu items", kind: "text", hint: "Separate items with |" },
  heading: { label: "Heading", kind: "text" },
  subheading: { label: "Subheading", kind: "textarea" },
  body: { label: "Text", kind: "textarea" },
  cta: { label: "Button label", kind: "text" },
  image: { label: "Placeholder label", kind: "text", hint: "Shown while no image URL is set." },
  imageUrl: { label: "Image URL (optional)", kind: "text", hint: "Public image URL for the preview. Merchants can replace it later." },
  layout: { label: "Layout", kind: "select", options: [["split", "Split — text and image"], ["full", "Full-width image"], ["centered", "Centred text"]] },
  imageSide: { label: "Image position", kind: "select", options: [["left", "Left"], ["right", "Right"]] },
  count: { label: "Products to show", kind: "number" },
  collection: { label: "Collection", kind: "text", hint: "all, or a collection handle" },
  items: { label: "Testimonials", kind: "textarea", hint: "quote|name, separated by ;" },
  phone: { label: "WhatsApp number", kind: "text", hint: "Leave empty to use the store phone" },
};

const TOKEN_COLOURS: [keyof ThemeTokens, string][] = [
  ["primary", "Primary (buttons, bars)"], ["onPrimary", "Text on primary"], ["accent", "Accent (badges, highlights)"],
  ["onAccent", "Text on accent"], ["background", "Page background"], ["text", "Body text"],
];

const CORE_SECTIONS = (Object.keys(SECTION_LABELS) as SectionType[]).filter((t) => !SECTION_REQUIRES_APP[t]);
const PLUGIN_SECTIONS = (Object.keys(SECTION_LABELS) as SectionType[]).filter((t) => !!SECTION_REQUIRES_APP[t]);
const newId = () => `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Super admin template builder: same section types as the merchant page builder, saved to the templates catalogue. */
export function TemplateBuilder({ mode, templateId, initial, ctx }: {
  mode: "create" | "edit"; templateId?: string; initial: Draft; ctx: SectionContext;
}) {
  const router = useRouter();
  const [history, setHistory] = useState<{ past: Draft[]; present: Draft; future: Draft[] }>({ past: [], present: initial, future: [] });
  const draft = history.present;
  const [selected, setSelected] = useState<string | null>(draft.sections.find((s) => s.type === "hero")?.id ?? draft.sections[0]?.id ?? null);
  const [panel, setPanel] = useState<"meta" | "sections" | "theme">("meta");
  const [device, setDevice] = useState<Device>("desktop");
  const [dirty, setDirty] = useState(false);
  const [status, setStatus] = useState<{ tone: "ok" | "bad" | "muted"; text: string }>({ tone: "muted", text: mode === "create" ? "New template — not saved yet." : "Loaded from MongoDB." });
  const [pending, start] = useTransition();

  const commit = useCallback((fn: (d: Draft) => Draft) => {
    setHistory((h) => ({ past: [...h.past.slice(-49), h.present], present: fn(h.present), future: [] }));
    setDirty(true);
  }, []);
  const undo = () => setHistory((h) => (h.past.length ? { past: h.past.slice(0, -1), present: h.past[h.past.length - 1]!, future: [h.present, ...h.future] } : h));
  const redo = () => setHistory((h) => (h.future.length ? { past: [...h.past, h.present], present: h.future[0]!, future: h.future.slice(1) } : h));

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const current = draft.sections.find((s) => s.id === selected);
  const move = (id: string, dir: -1 | 1) => commit((d) => {
    const i = d.sections.findIndex((s) => s.id === id), j = i + dir;
    if (i < 0 || j < 0 || j >= d.sections.length) return d;
    const next = [...d.sections];
    [next[i], next[j]] = [next[j]!, next[i]!];
    return { ...d, sections: next };
  });
  const patchSection = (id: string, patch: Partial<Section>) => commit((d) => ({ ...d, sections: d.sections.map((s) => (s.id === id ? { ...s, ...patch } : s)) }));
  const setSetting = (id: string, key: string, value: string | number) => commit((d) => ({
    ...d, sections: d.sections.map((s) => (s.id === id ? { ...s, settings: { ...s.settings, [key]: value } } : s)),
  }));
  const remove = (id: string) => { commit((d) => ({ ...d, sections: d.sections.filter((s) => s.id !== id) })); setSelected(null); };
  const add = (type: SectionType) => {
    const id = newId();
    commit((d) => {
      const footer = d.sections.findIndex((s) => s.type === "footer");
      const sec: Section = { id, type, settings: { ...SECTION_DEFAULTS[type] } };
      const next = [...d.sections];
      next.splice(footer < 0 ? next.length : footer, 0, sec);
      return { ...d, sections: next };
    });
    setSelected(id);
    setPanel("sections");
  };
  const toggleCategory = (c: StoreCategory) => commit((d) => {
    const has = d.bestFor.includes(c);
    const bestFor = has ? d.bestFor.filter((x) => x !== c) : [...d.bestFor, c];
    return { ...d, bestFor: bestFor.length ? bestFor.slice(0, 6) : d.bestFor };
  });

  const save = () => start(async () => {
    if (draft.name.trim().length < 2) { setStatus({ tone: "bad", text: "Enter a template name." }); setPanel("meta"); return; }
    if (!draft.bestFor.length) { setStatus({ tone: "bad", text: "Pick at least one category." }); setPanel("meta"); return; }
    if (draft.sections.length < 2) { setStatus({ tone: "bad", text: "Add at least two sections." }); setPanel("sections"); return; }
    const payload = {
      name: draft.name, tagline: draft.tagline, bestFor: draft.bestFor, free: draft.free, active: draft.active,
      tokens: draft.tokens, sections: draft.sections,
    };
    const res: TemplateSaveState = mode === "create"
      ? await createTemplateAction({}, payload)
      : await updateTemplateAction(templateId!, {}, payload);
    if (res.error) { setStatus({ tone: "bad", text: res.error }); return; }
    setDirty(false);
    setStatus({ tone: "ok", text: res.ok ?? "Saved." });
    if (mode === "create" && res.id) router.replace(`/superadmin/templates/${res.id}`);
    else router.refresh();
  });

  const style = useMemo(() => themeStyle(draft.tokens), [draft.tokens]);
  const pane = useRef<HTMLElement>(null);
  const [paneWidth, setPaneWidth] = useState(1000);
  useEffect(() => {
    const el = pane.current;
    if (!el) return;
    // Measure on window resize only. ResizeObserver + CSS `zoom` feedback makes the preview blink
    // (zoom changes layout → scrollbar → width → zoom again).
    const measure = () => {
      const next = Math.round(el.clientWidth);
      setPaneWidth((prev) => (Math.abs(prev - next) < 2 ? prev : next));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);
  const scale = Math.min(1, (paneWidth - 2) / WIDTHS[device]);

  return (
    <div className="flex h-dvh flex-col bg-ground">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line bg-surface px-4">
        <a href="/superadmin/templates" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink"><Icon name="chevron-left" size={16} /> Templates</a>
        <span className="h-6 w-px bg-line" />
        <span className="truncate font-semibold">{draft.name.trim() || "Untitled template"}</span>
        <span className="hidden text-xs text-muted md:inline">{mode === "create" ? "New template" : `Edit · ${templateId}`}</span>
        <div className="flex-1" />
        <div className="hidden items-center rounded-control border border-line p-0.5 md:flex" role="group" aria-label="Preview size">
          {(["desktop", "tablet", "phone"] as Device[]).map((d) => (
            <button key={d} type="button" onClick={() => setDevice(d)} aria-pressed={device === d} aria-label={`${d} preview`}
              className={cn("flex size-8 items-center justify-center rounded-[4px]", device === d ? "bg-teal-50 text-teal-700" : "text-muted hover:text-ink")}>
              <Icon name={d === "desktop" ? "monitor" : d} size={16} />
            </button>
          ))}
        </div>
        <button type="button" onClick={undo} disabled={!history.past.length} aria-label="Undo" className="flex size-9 items-center justify-center rounded-control text-ink disabled:text-line"><Icon name="undo" size={17} /></button>
        <button type="button" onClick={redo} disabled={!history.future.length} aria-label="Redo" className="flex size-9 items-center justify-center rounded-control text-ink disabled:text-line"><Icon name="redo" size={17} /></button>
        <span role="status" className={cn("hidden max-w-72 truncate text-xs lg:inline", status.tone === "ok" ? "text-ok" : status.tone === "bad" ? "text-bad" : "text-muted")}>{dirty ? "Unsaved changes" : status.text}</span>
        <Button size="sm" disabled={pending} onClick={save}>{pending ? "Saving…" : mode === "create" ? "Create template" : "Save template"}</Button>
      </header>

      <div className="flex min-h-0 flex-1">
        <aside className="flex w-[320px] shrink-0 flex-col border-r border-line bg-surface">
          <div className="grid grid-cols-3 border-b border-line" role="tablist">
            {([["meta", "Details"], ["sections", "Sections"], ["theme", "Theme"]] as const).map(([p, label]) => (
              <button key={p} type="button" role="tab" aria-selected={panel === p} onClick={() => setPanel(p)}
                className={cn("h-11 text-sm font-semibold", panel === p ? "border-b-2 border-teal-700 text-ink" : "text-muted")}>{label}</button>
            ))}
          </div>

          {panel === "meta" ? (
            <div className="flex flex-col gap-4 overflow-y-auto p-4">
              <label className="flex flex-col gap-1.5 text-sm">
                <span className="font-medium text-ink-2">Name</span>
                <input value={draft.name} onChange={(e) => commit((d) => ({ ...d, name: e.target.value.slice(0, 60) }))} className="h-10 rounded-control border border-control px-3" placeholder="e.g. Indus" />
              </label>
              <label className="flex flex-col gap-1.5 text-sm">
                <span className="font-medium text-ink-2">Tagline</span>
                <textarea value={draft.tagline} rows={2} onChange={(e) => commit((d) => ({ ...d, tagline: e.target.value.slice(0, 160) }))} className="rounded-control border border-control px-3 py-2" placeholder="One short line for the gallery" />
              </label>
              <fieldset>
                <legend className="mb-2 text-sm font-medium text-ink-2">Best for</legend>
                <div className="flex flex-wrap gap-2">
                  {CATEGORIES.map((c) => (
                    <button key={c.id} type="button" onClick={() => toggleCategory(c.id)}
                      className={cn("rounded-full border px-3 py-1 text-xs font-semibold", draft.bestFor.includes(c.id) ? "border-teal-700 bg-teal-50 text-teal-700" : "border-line text-muted")}>
                      {c.label}
                    </button>
                  ))}
                </div>
              </fieldset>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.free} onChange={(e) => commit((d) => ({ ...d, free: e.target.checked }))} /> Free for Starter plan</label>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.active} onChange={(e) => commit((d) => ({ ...d, active: e.target.checked }))} /> Visible to merchants</label>
              <p className="text-xs text-muted">Editing a template never changes stores that already started from it — each store keeps its own copy.</p>
            </div>
          ) : panel === "sections" ? (
            <div className="flex min-h-0 flex-1 flex-col">
              <ol className="flex-1 overflow-y-auto p-2" aria-label="Template sections">
                {draft.sections.map((s, i) => {
                  const needs = SECTION_REQUIRES_APP[s.type];
                  return (
                    <li key={s.id}>
                      <div className={cn("group flex items-center gap-1 rounded-control pr-1", selected === s.id ? "bg-teal-50" : "hover:bg-subtle")}>
                        <button type="button" onClick={() => setSelected(s.id)} className={cn("flex h-10 flex-1 items-center gap-2 truncate px-2.5 text-left text-sm", s.hidden && "text-muted line-through", selected === s.id && "font-semibold text-teal-700")}>
                          <Icon name="drag" size={14} className="shrink-0 text-muted" />{SECTION_LABELS[s.type]}
                          {needs && <span className="rounded bg-saffron-50 px-1.5 text-[10px] font-semibold text-saffron-700">Plugin</span>}
                        </button>
                        <button type="button" aria-label={`Move ${SECTION_LABELS[s.type]} up`} disabled={i === 0} onClick={() => move(s.id, -1)} className="flex size-7 items-center justify-center rounded text-muted hover:text-ink disabled:opacity-30"><Icon name="chevron-up" size={15} /></button>
                        <button type="button" aria-label={`Move ${SECTION_LABELS[s.type]} down`} disabled={i === draft.sections.length - 1} onClick={() => move(s.id, 1)} className="flex size-7 items-center justify-center rounded text-muted hover:text-ink disabled:opacity-30"><Icon name="chevron-down" size={15} /></button>
                        <button type="button" aria-label={s.hidden ? `Show ${SECTION_LABELS[s.type]}` : `Hide ${SECTION_LABELS[s.type]}`} onClick={() => patchSection(s.id, { hidden: !s.hidden })} className="flex size-7 items-center justify-center rounded text-muted hover:text-ink"><Icon name={s.hidden ? "eye-off" : "eye"} size={15} /></button>
                      </div>
                    </li>
                  );
                })}
              </ol>
              <div className="border-t border-line p-3">
                <label htmlFor="add-section" className="mb-1.5 block text-xs font-medium text-muted">Add section</label>
                <select id="add-section" value="" onChange={(e) => e.target.value && add(e.target.value as SectionType)} className="h-10 w-full rounded-control border border-control bg-surface px-2 text-sm">
                  <option value="">Choose a section…</option>
                  <optgroup label="Core">{CORE_SECTIONS.map((t) => <option key={t} value={t}>{SECTION_LABELS[t]}</option>)}</optgroup>
                  <optgroup label="Plugin sections">{PLUGIN_SECTIONS.map((t) => <option key={t} value={t}>{SECTION_LABELS[t]}</option>)}</optgroup>
                </select>
                <p className="mt-2 text-[11px] text-muted">Same blocks as existing templates: announcement, header, hero, products, collections, story, testimonials, newsletter, footer, plus plugin blocks.</p>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-4 overflow-y-auto p-4">
              {TOKEN_COLOURS.map(([key, label]) => (
                <label key={key} className="flex items-center justify-between gap-3 text-sm">
                  <span>{label}</span>
                  <span className="flex items-center gap-2">
                    <span className="font-mono text-xs text-muted">{String(draft.tokens[key])}</span>
                    <input type="color" value={String(draft.tokens[key])} onChange={(e) => commit((d) => ({ ...d, tokens: { ...d.tokens, [key]: e.target.value } }))} className="size-8 cursor-pointer rounded border border-line" />
                  </span>
                </label>
              ))}
              <label className="flex flex-col gap-1.5 text-sm">
                <span>Corner radius: <span className="font-mono">{draft.tokens.radius}px</span></span>
                <input type="range" min={0} max={24} value={draft.tokens.radius} onChange={(e) => commit((d) => ({ ...d, tokens: { ...d.tokens, radius: Number(e.target.value) } }))} />
              </label>
              <label className="flex flex-col gap-1.5 text-sm">
                <span>Heading font</span>
                <select value={draft.tokens.font} onChange={(e) => commit((d) => ({ ...d, tokens: { ...d.tokens, font: e.target.value as ThemeTokens["font"] } }))} className="h-10 rounded-control border border-control bg-surface px-2">
                  <option value="sans">Sans — clean and modern</option><option value="serif">Serif — editorial</option><option value="display">Display — bold</option>
                </select>
              </label>
            </div>
          )}
        </aside>

        <main ref={pane} className="min-w-0 flex-1 overflow-y-auto overflow-x-hidden p-6" aria-label="Preview">
          <div className="mx-auto w-fit overflow-hidden rounded-card border border-line bg-white shadow-sm">
            <div className="@container" style={{ width: WIDTHS[device], zoom: scale, transform: "translateZ(0)", ...style }}>
              {draft.sections.filter((s) => !s.hidden).map((s) => (
                <div key={s.id} onClick={() => { setSelected(s.id); setPanel("sections"); }}
                  className={cn("relative cursor-pointer outline-offset-[-2px]", selected === s.id ? "outline-2 outline-teal-700 outline" : "hover:outline-2 hover:outline-dashed hover:outline-teal-700/50")}>
                  <SectionView section={s} ctx={ctx} />
                </div>
              ))}
              {draft.sections.every((s) => s.hidden) && <p className="p-16 text-center text-muted">All sections are hidden.</p>}
            </div>
          </div>
        </main>

        <aside className="hidden w-[320px] shrink-0 flex-col overflow-y-auto border-l border-line bg-surface xl:flex">
          {current ? (
            <div className="flex flex-col gap-4 p-4">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">{SECTION_LABELS[current.type]}</h2>
                <button type="button" onClick={() => remove(current.id)} className="inline-flex items-center gap-1 text-[13px] font-semibold text-bad"><Icon name="trash" size={14} /> Remove</button>
              </div>
              {(current.type === "hero" || current.type === "image-with-text") && !("imageUrl" in current.settings) && (
                <button type="button" className="text-left text-xs font-semibold text-teal-700" onClick={() => setSetting(current.id, "imageUrl", "")}>Add optional image URL field</button>
              )}
              {Object.entries(current.settings).filter(([key]) => key !== "imageId").map(([key, value]) => {
                const f = FIELDS[key] ?? { label: key, kind: "text" as const };
                const id = `f-${current.id}-${key}`;
                return (
                  <div key={key} className="flex flex-col gap-1.5">
                    <label htmlFor={id} className="text-[13px] font-medium text-ink-2">{f.label}</label>
                    {f.kind === "textarea" ? (
                      <textarea id={id} value={String(value)} rows={4} onChange={(e) => setSetting(current.id, key, e.target.value)} className="rounded-control border border-control px-3 py-2 text-sm" />
                    ) : f.kind === "select" ? (
                      <select id={id} value={String(value)} onChange={(e) => setSetting(current.id, key, e.target.value)} className="h-10 rounded-control border border-control bg-surface px-2 text-sm">
                        {f.options!.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                      </select>
                    ) : (
                      <input id={id} type={f.kind === "number" ? "number" : "text"} min={f.kind === "number" ? 1 : undefined} max={f.kind === "number" ? 24 : undefined}
                        value={String(value)} onChange={(e) => setSetting(current.id, key, f.kind === "number" ? Math.max(1, Math.min(24, Number(e.target.value) || 1)) : e.target.value)}
                        className="h-10 rounded-control border border-control px-3 text-sm" />
                    )}
                    {f.hint && <span className="text-xs text-muted">{f.hint}</span>}
                  </div>
                );
              })}
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!current.hidden} onChange={(e) => patchSection(current.id, { hidden: e.target.checked })} /> Hide this section</label>
            </div>
          ) : (
            <Empty icon="layers" text="Select a section in the list or click it in the preview to edit it." />
          )}
        </aside>
      </div>
    </div>
  );
}

function Empty({ icon, text }: { icon: IconName; text: string }) {
  return <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center text-sm text-muted"><Icon name={icon} size={28} />{text}</div>;
}
