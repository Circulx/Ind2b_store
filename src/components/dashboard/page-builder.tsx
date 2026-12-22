"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import type { CustomPage, PageKind, Section, SectionType, StoreSettings, ThemeBrand, ThemeTokens } from "@/lib/types";
import {
  HOME_BODY_SECTIONS, SECTION_DEFAULTS, SECTION_LABELS, SECTION_REQUIRES_APP, SectionView, themeStyle, type SectionContext,
} from "@/components/sections";
import { CARD_STYLE_OPTIONS, FONT_OPTIONS, TOKEN_COLOUR_FIELDS } from "@/components/sections/builder-fields";
import { SectionSettings, type LinkOption } from "@/components/sections/section-settings";
import {
  BLANK_PAGE, CHROME_TYPES, HANDLE_RE, MAIN_SECTION_TYPES, PAGE_KINDS, PAGE_KIND_LABELS, PAGE_PRESETS, isChrome, pageSections, toHandle, type PagePreset,
} from "@/lib/theme-content";
import { Button, Icon, cn, type IconName } from "@/components/ui";
import { SingleImageField } from "./image-upload";
import { restoreVersion, saveDraft } from "@/actions/page-builder";
import type { ThemeVersionInfo } from "@/lib/services";

export type EditorDraft = {
  sections: Section[]; tokens: ThemeTokens;
  pages: Partial<Record<PageKind, Section[]>>; customPages: CustomPage[]; brand: ThemeBrand;
};
/** What the editor shows: the home page, the shared header & footer, a store page, or one of the merchant's pages. */
export type EditorView = "home" | "chrome" | PageKind | `custom:${string}`;
type Device = "desktop" | "tablet" | "phone";
type StoreInfo = { name: string; settings: Pick<StoreSettings, "email" | "phone" | "address" | "shipping"> };

const WIDTHS: Record<Device, number> = { desktop: 1280, tablet: 820, phone: 390 };
const TOKEN_COLOURS = TOKEN_COLOUR_FIELDS;
const MAX_PAGES = 20;
const newId = () => `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const isMain = (t: SectionType) => MAIN_SECTION_TYPES.includes(t);
const customId = (v: EditorView) => (v.startsWith("custom:") ? v.slice(7) : null);

/** Sections of the current view. */
function viewSections(d: EditorDraft, view: EditorView): Section[] {
  if (view === "home") return d.sections.filter((s) => !isChrome(s.type));
  if (view === "chrome") return d.sections.filter((s) => isChrome(s.type));
  const cid = customId(view);
  if (cid) return d.customPages.find((p) => p.id === cid)?.sections ?? [];
  return pageSections(d, view as PageKind);
}

/** Applies `fn` to the sections of one view and returns the new draft. */
function withView(d: EditorDraft, view: EditorView, fn: (list: Section[]) => Section[]): EditorDraft {
  if (view === "home" || view === "chrome") {
    const chrome = d.sections.filter((s) => isChrome(s.type));
    const body = d.sections.filter((s) => !isChrome(s.type));
    const nextChrome = view === "chrome" ? fn(chrome) : chrome;
    const nextBody = view === "home" ? fn(body) : body;
    return { ...d, sections: [...nextChrome.filter((s) => s.type !== "footer"), ...nextBody, ...nextChrome.filter((s) => s.type === "footer")] };
  }
  const cid = customId(view);
  if (cid) return { ...d, customPages: d.customPages.map((p) => (p.id === cid ? { ...p, sections: fn(p.sections) } : p)) };
  const kind = view as PageKind;
  return { ...d, pages: { ...d.pages, [kind]: fn(pageSections(d, kind)) } };
}

const WIDE_QUERY = "(min-width: 80rem)";
function subscribeWide(cb: () => void) {
  const mq = window.matchMedia(WIDE_QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

export function Editor({ initial, ctx, storeName, liveUrl, previewToken, publishedVersion, versions, hasDraft, appliedTemplate, restoredVersion, storeInfo, initialView = "home", startAdding = false }: {
  initial: EditorDraft; ctx: SectionContext; storeName: string; liveUrl: string; previewToken?: string; publishedVersion: number; versions: ThemeVersionInfo[];
  hasDraft: boolean; appliedTemplate?: string; restoredVersion?: number; storeInfo: StoreInfo; initialView?: EditorView; startAdding?: boolean;
}) {
  const [history, setHistory] = useState<{ past: EditorDraft[]; present: EditorDraft; future: EditorDraft[] }>({ past: [], present: initial, future: [] });
  const draft = history.present;
  const [view, setView] = useState<EditorView>(() => (customId(initialView) && !initial.customPages.some((p) => p.id === customId(initialView)) ? "home" : initialView));
  const [adding, setAdding] = useState(startAdding);
  const list = viewSections(draft, view);
  const [selected, setSelected] = useState<string | null>(() => viewSections(initial, view).find((s) => s.type === "hero" || isMain(s.type))?.id ?? null);
  // Below xl there is no right panel, so the left panel swaps to the picked section's settings.
  const wide = useSyncExternalStore(subscribeWide, () => window.matchMedia(WIDE_QUERY).matches, () => true);
  const [editing, setEditing] = useState(false);
  const pick = (id: string) => { setSelected(id); setEditing(true); };
  const [panel, setPanel] = useState<"sections" | "theme" | "history">("sections");
  const [device, setDevice] = useState<Device>("desktop");
  const [dirty, setDirty] = useState(false);
  const leaving = useRef(false);
  const [status, setStatus] = useState<{ tone: "ok" | "bad" | "muted"; text: string }>(
    appliedTemplate ? { tone: "ok", text: `Template “${appliedTemplate}” loaded as a draft. Publish to make it live.` }
      : restoredVersion ? { tone: "ok", text: `Version ${restoredVersion} loaded into the editor. Publish to make it live again.` }
        : hasDraft ? { tone: "muted", text: "You have unpublished changes." } : { tone: "muted", text: `Live version ${publishedVersion}` });
  const [pending, start] = useTransition();

  const commit = useCallback((fn: (d: EditorDraft) => EditorDraft) => {
    setHistory((h) => ({ past: [...h.past.slice(-49), h.present], present: fn(h.present), future: [] }));
    setDirty(true);
  }, []);
  const undo = () => setHistory((h) => (h.past.length ? { past: h.past.slice(0, -1), present: h.past[h.past.length - 1]!, future: [h.present, ...h.future] } : h));
  const redo = () => setHistory((h) => (h.future.length ? { past: [...h.past, h.present], present: h.future[0]!, future: h.future.slice(1) } : h));

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty && !leaving.current) e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // A deleted or undone page cannot stay open.
  useEffect(() => {
    const cid = customId(view);
    if (cid && !draft.customPages.some((p) => p.id === cid)) setView("home");
  }, [draft.customPages, view]);

  const open = (v: EditorView) => {
    setView(v); setAdding(false); setPanel("sections"); setEditing(false);
    setSelected(viewSections(draft, v).find((s) => s.type === "hero" || isMain(s.type) || s.type === "header")?.id ?? null);
    syncUrl(v);
  };
  const syncUrl = (v: EditorView) => {
    const url = new URL(window.location.href);
    url.searchParams.set("page", v);
    window.history.replaceState(null, "", url);
  };

  const installed = ctx.store.installedApps;
  const appOk = (t: SectionType) => !SECTION_REQUIRES_APP[t] || installed.includes(SECTION_REQUIRES_APP[t]!);
  const available: SectionType[] = view === "chrome"
    ? CHROME_TYPES.filter((t) => !list.some((s) => s.type === t))
    : HOME_BODY_SECTIONS.filter((t) => appOk(t) && (view === "home" || t !== "whatsapp-button"));
  const allChrome = draft.sections.filter((s) => isChrome(s.type));
  const current = list.find((s) => s.id === selected) ?? (view !== "chrome" ? allChrome.find((s) => s.id === selected) : undefined);
  const currentView: EditorView = current && isChrome(current.type) ? "chrome" : view;
  const page = draft.customPages.find((p) => p.id === customId(view));

  const move = (id: string, dir: -1 | 1) => commit((d) => withView(d, view, (xs) => {
    const i = xs.findIndex((s) => s.id === id), j = i + dir;
    if (i < 0 || j < 0 || j >= xs.length) return xs;
    const next = [...xs];
    [next[i], next[j]] = [next[j]!, next[i]!];
    return next;
  }));
  const patch = (v: EditorView, id: string, fn: (s: Section) => Section) => commit((d) => withView(d, v, (xs) => xs.map((s) => (s.id === id ? fn(s) : s))));
  const setSetting = (id: string, key: string, value: string | number | boolean) => patch(currentView, id, (s) => ({ ...s, settings: { ...s.settings, [key]: value } }));
  const setImage = (id: string, img: { id: string; url: string } | null) => patch(currentView, id, (s) => {
    const { imageId: _i, imageUrl: _u, ...rest } = s.settings;
    return { ...s, settings: img ? { ...rest, imageId: img.id, imageUrl: img.url } : rest };
  });
  const remove = (id: string) => { commit((d) => withView(d, currentView, (xs) => xs.filter((s) => s.id !== id))); setSelected(null); setEditing(false); };
  const duplicate = (sec: Section) => {
    const id = newId();
    commit((d) => withView(d, currentView, (xs) => {
      const i = xs.findIndex((s) => s.id === sec.id);
      const next = [...xs];
      next.splice(i + 1, 0, { ...sec, id, settings: { ...sec.settings } });
      return next;
    }));
    setSelected(id);
  };
  const add = (type: SectionType) => {
    const id = newId();
    commit((d) => withView(d, view, (xs) => {
      const sec: Section = { id, type, settings: { ...SECTION_DEFAULTS[type] } };
      if (view === "chrome") return type === "footer" ? [...xs, sec] : [sec, ...xs];
      return [...xs, sec];
    }));
    pick(id);
    setPanel("sections");
  };

  /* ---------------- pages */
  const addPage = (preset: PagePreset) => {
    let handle = preset.handle, n = 2;
    while (draft.customPages.some((p) => p.handle === handle)) handle = `${preset.handle}-${n++}`;
    const id = `pg${newId()}`;
    const sections = preset.sections(storeInfo).map((s) => ({ ...s, id: newId() + s.id.slice(-2) }));
    commit((d) => ({ ...d, customPages: [...d.customPages, { id, handle, title: preset.title, sections }] }));
    setAdding(false);
    setView(`custom:${id}`);
    syncUrl(`custom:${id}`);
    setSelected(sections[0]?.id ?? null);
  };
  const patchPage = (id: string, p: Partial<CustomPage>) => commit((d) => ({ ...d, customPages: d.customPages.map((x) => (x.id === id ? { ...x, ...p } : x)) }));
  const deletePage = (id: string) => {
    if (!window.confirm("Delete this page? Links to it will stop working once you publish.")) return;
    commit((d) => ({ ...d, customPages: d.customPages.filter((p) => p.id !== id) }));
    open("home");
  };

  const links = useMemo<LinkOption[]>(() => [
    { label: "Home", value: "/", group: "Store" },
    { label: "All products", value: "/collections/all", group: "Store" },
    { label: "Cart", value: "/cart", group: "Store" },
    { label: "Your account", value: "/account", group: "Store" },
    ...ctx.collections.map((c) => ({ label: c.title, value: `/collections/${c.handle}`, group: "Collections" })),
    ...draft.customPages.map((p) => ({ label: p.title, value: `/pages/${p.handle}`, group: "Your pages" })),
    ...["contact", "shipping", "returns", "privacy", "terms"].filter((h) => !draft.customPages.some((p) => p.handle === h))
      .map((h) => ({ label: `${PAGE_PRESETS.find((p) => p.handle === h)!.title} (ready-made)`, value: `/pages/${h}`, group: "Your pages" })),
    ...ctx.products.slice(0, 40).map((p) => ({ label: p.title, value: `/products/${p.handle}`, group: "Products" })),
  ], [ctx.collections, ctx.products, draft.customPages]);

  const save = (publish: boolean) => start(async () => {
    const res = await saveDraft(draft, publish);
    if (!res.ok) { setStatus({ tone: "bad", text: res.error }); return; }
    setDirty(false);
    setStatus({ tone: "ok", text: publish ? `Published — version ${res.published} is live.` : `Draft saved at ${new Date(res.savedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}` });
  });

  const style = useMemo(() => themeStyle(draft.tokens), [draft.tokens]);
  const pane = useRef<HTMLElement>(null);
  const [paneWidth, setPaneWidth] = useState(1000);
  useEffect(() => {
    const el = pane.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setPaneWidth(e!.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const scale = Math.min(1, (paneWidth - 2) / WIDTHS[device]);

  // Preview: header and footer around the page being edited.
  const top = allChrome.filter((s) => s.type !== "footer");
  const bottom = allChrome.filter((s) => s.type === "footer");
  const body = view === "chrome" ? null : list;
  const shown = (xs: Section[]) => xs.filter((s) => !s.hidden && appOk(s.type));
  const block = (s: Section) => (
    <div key={s.id} onClick={() => { if (isChrome(s.type) && view !== "chrome" && view !== "home") open("chrome"); pick(s.id); setPanel("sections"); setAdding(false); }}
      className={cn("relative cursor-pointer outline-offset-[-2px]", selected === s.id ? "outline-2 outline-teal-700 outline" : "hover:outline-2 hover:outline-dashed hover:outline-teal-700/50")}>
      <SectionView section={s} ctx={ctx} />
    </div>
  );
  const settingsPane = current ? (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">{SECTION_LABELS[current.type]}</h2>
        {!isMain(current.type) && (
          <div className="flex items-center gap-3">
            {!isChrome(current.type) && <button onClick={() => duplicate(current)} className="inline-flex items-center gap-1 text-[13px] font-semibold text-teal-700"><Icon name="copy" size={14} /> Duplicate</button>}
            <button onClick={() => remove(current.id)} className="inline-flex items-center gap-1 text-[13px] font-semibold text-bad"><Icon name="trash" size={14} /> Remove</button>
          </div>
        )}
      </div>
      {isMain(current.type) && <p className="rounded-control bg-subtle p-3 text-xs text-muted">This block shows the real {current.type === "main-product" ? "product" : current.type === "main-collection" ? "products" : "cart"} for each shopper. It cannot be removed, but you can change how it looks.</p>}
      {current.type === "header" && <p className="text-xs text-muted">Your logo is set in <a href="/dashboard/settings" className="font-semibold text-teal-700">Settings</a>.</p>}
      {(current.type === "hero" || current.type === "image-with-text") && (
        <SingleImageField purpose="section" label="Image"
          value={typeof current.settings.imageUrl === "string" ? { url: current.settings.imageUrl } : null}
          hint="JPG, PNG or WebP up to 8 MB. Wide images (about 2400 px) look best."
          onChange={(img) => setImage(current.id, img ? { id: img.id, url: img.url } : null)} />
      )}
      <SectionSettings section={current} links={links} collections={ctx.collections} hide={["image"]}
        onSetting={(k, v) => setSetting(current.id, k, v)}
        imageInput={({ value, label, onChange }) => (
          <SingleImageField purpose="section" label={label} value={value ? { url: value } : null}
            onChange={(img) => onChange(img?.url ?? "")} />
        )} />
      {!isMain(current.type) && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!current.hidden} onChange={(e) => patch(currentView, current.id, (s) => ({ ...s, hidden: e.target.checked }))} /> Hide this section</label>}
    </div>
  ) : null;

  const livePath = view === "home" || view === "chrome" ? "/"
    : view === "collection" ? "/collections/all"
      : view === "cart" ? "/cart"
        : view === "product" ? (ctx.products[0] ? `/products/${ctx.products[0].handle}` : "/")
          : page ? `/pages/${page.handle}` : "/";
  // Before launch the store is only visible through the owner's signed preview link.
  const liveLink = previewToken
    ? `${liveUrl}/preview?t=${previewToken}${livePath === "/" ? "" : `&to=${encodeURIComponent(livePath)}`}`
    : livePath === "/" ? liveUrl : `${liveUrl}${livePath}`;

  const loadVersion = (v: number) => {
    if (!window.confirm(dirty
      ? `Load version ${v} into the editor? Your unsaved changes will be lost.`
      : `Load version ${v} into the editor? It replaces your current draft. Your live store does not change until you publish.`)) return;
    start(async () => {
      const res = await restoreVersion(v);
      if (!res.ok) { setStatus({ tone: "bad", text: res.error }); return; }
      leaving.current = true;
      window.location.assign(`/dashboard/editor?restored=${v}`);
    });
  };

  return (
    <div className="flex h-dvh flex-col bg-ground">
      {/* ---------------------------------------------------------------- top bar */}
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line bg-surface px-4">
        <a href="/dashboard/online-store" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink"><Icon name="chevron-left" size={16} /> Exit</a>
        <span className="h-6 w-px bg-line" />
        <span className="hidden truncate font-semibold lg:inline">{storeName}</span>
        <PagePicker view={view} pages={draft.customPages} onOpen={open} onAdd={() => { setAdding(true); setPanel("sections"); }} />
        <div className="flex-1" />
        <div className="hidden items-center rounded-control border border-line p-0.5 md:flex" role="group" aria-label="Preview size">
          {(["desktop", "tablet", "phone"] as Device[]).map((d) => (
            <button key={d} onClick={() => setDevice(d)} aria-pressed={device === d} aria-label={`${d} preview`}
              className={cn("flex size-8 items-center justify-center rounded-[4px]", device === d ? "bg-teal-50 text-teal-700" : "text-muted hover:text-ink")}>
              <Icon name={d === "desktop" ? "monitor" : d} size={16} />
            </button>
          ))}
        </div>
        <button onClick={undo} disabled={!history.past.length} aria-label="Undo" className="flex size-9 items-center justify-center rounded-control text-ink disabled:text-line"><Icon name="undo" size={17} /></button>
        <button onClick={redo} disabled={!history.future.length} aria-label="Redo" className="flex size-9 items-center justify-center rounded-control text-ink disabled:text-line"><Icon name="redo" size={17} /></button>
        <span role="status" className={cn("hidden max-w-72 truncate text-xs xl:inline", status.tone === "ok" ? "text-ok" : status.tone === "bad" ? "text-bad" : "text-muted")}>{dirty ? "Unsaved changes" : status.text}</span>
        <a href={liveLink} target="_blank" rel="noopener" className="hidden text-sm font-semibold text-teal-700 md:inline">View live</a>
        <Button size="sm" variant="secondary" disabled={pending || !dirty} onClick={() => save(false)}>Save draft</Button>
        <Button size="sm" disabled={pending} onClick={() => save(true)}>{pending ? "Saving…" : "Publish"}</Button>
      </header>
      {status.tone === "bad" && <p role="alert" className="border-b border-line bg-bad-50 px-4 py-2 text-sm text-bad xl:hidden">{status.text}</p>}

      <div className="flex min-h-0 flex-1">
        {/* ---------------------------------------------------------------- left: sections / theme */}
        <aside className="flex w-[300px] shrink-0 flex-col border-r border-line bg-surface">
          <div className="grid grid-cols-3 border-b border-line" role="tablist">
            {(["sections", "theme", "history"] as const).map((p) => (
              <button key={p} role="tab" aria-selected={panel === p} onClick={() => setPanel(p)}
                className={cn("h-11 text-sm font-semibold capitalize", panel === p ? "border-b-2 border-teal-700 text-ink" : "text-muted")}>{p}</button>
            ))}
          </div>

          {panel === "theme" ? (
            <ThemePanel draft={draft} commit={commit} />
          ) : panel === "history" ? (
            <HistoryPanel versions={versions} live={publishedVersion} busy={pending} onLoad={loadVersion} />
          ) : adding ? (
            <AddPagePanel existing={draft.customPages} full={draft.customPages.length >= MAX_PAGES} onPick={addPage} onCancel={() => setAdding(false)} />
          ) : (
            <>
            {settingsPane && editing && !wide && (
              <div className="min-h-0 flex-1 overflow-y-auto">
                <button onClick={() => setEditing(false)} className="flex w-full items-center gap-1.5 border-b border-line px-4 py-3 text-sm font-semibold text-teal-700"><Icon name="chevron-left" size={16} /> All sections</button>
                {settingsPane}
              </div>
            )}
            <div className={cn("min-h-0 flex-1 flex-col", settingsPane && editing && !wide ? "hidden" : "flex")}>
              {page && <PageSettings page={page} others={draft.customPages.filter((p) => p.id !== page.id)} onChange={(p) => patchPage(page.id, p)} onDelete={() => deletePage(page.id)} />}
              {view === "chrome" && <p className="border-b border-line px-4 py-3 text-xs text-muted">The announcement bar, header and footer appear on every page of your store.</p>}
              {(view === "product" || view === "collection" || view === "cart") && <p className="border-b border-line px-4 py-3 text-xs text-muted">Every {view} uses this layout. Add sections above or below the core block, such as FAQs, trust badges or more products.</p>}
              <ol className="flex-1 overflow-y-auto p-2" aria-label="Page sections">
                {list.map((s, i) => {
                  const needs = SECTION_REQUIRES_APP[s.type];
                  const core = isMain(s.type);
                  return (
                    <li key={s.id}>
                      <div className={cn("group flex items-center gap-1 rounded-control pr-1", selected === s.id ? "bg-teal-50" : "hover:bg-subtle")}>
                        <button onClick={() => pick(s.id)} className={cn("flex h-10 min-w-0 flex-1 items-center gap-2 truncate px-2.5 text-left text-sm", s.hidden && "text-muted line-through", selected === s.id && "font-semibold text-teal-700")}>
                          <Icon name={core ? "lock" : "drag"} size={14} className="shrink-0 text-muted" /><span className="truncate">{SECTION_LABELS[s.type]}</span>
                          {needs && <span className="rounded bg-saffron-50 px-1.5 text-[10px] font-semibold text-saffron-700">Plugin</span>}
                          {core && <span className="rounded bg-teal-50 px-1.5 text-[10px] font-semibold text-teal-700">Core</span>}
                        </button>
                        <button aria-label={`Move ${SECTION_LABELS[s.type]} up`} disabled={i === 0} onClick={() => move(s.id, -1)} className="flex size-7 items-center justify-center rounded text-muted hover:text-ink disabled:opacity-30"><Icon name="chevron-up" size={15} /></button>
                        <button aria-label={`Move ${SECTION_LABELS[s.type]} down`} disabled={i === list.length - 1} onClick={() => move(s.id, 1)} className="flex size-7 items-center justify-center rounded text-muted hover:text-ink disabled:opacity-30"><Icon name="chevron-down" size={15} /></button>
                        {!core && <button aria-label={s.hidden ? `Show ${SECTION_LABELS[s.type]}` : `Hide ${SECTION_LABELS[s.type]}`} onClick={() => patch(view, s.id, (x) => ({ ...x, hidden: !x.hidden }))} className="flex size-7 items-center justify-center rounded text-muted hover:text-ink"><Icon name={s.hidden ? "eye-off" : "eye"} size={15} /></button>}
                      </div>
                    </li>
                  );
                })}
                {list.length === 0 && <li className="p-4 text-center text-sm text-muted">No sections yet. Add one below.</li>}
              </ol>
              <div className="border-t border-line p-3">
                {available.length > 0 ? (
                  <>
                    <label htmlFor="add-section" className="mb-1.5 block text-xs font-medium text-muted">Add section</label>
                    <select id="add-section" value="" onChange={(e) => e.target.value && add(e.target.value as SectionType)} className="h-10 w-full rounded-control border border-control bg-surface px-2 text-sm">
                      <option value="">Choose a section…</option>
                      {available.map((t) => <option key={t} value={t}>{SECTION_LABELS[t]}{SECTION_REQUIRES_APP[t] ? " (plugin)" : ""}</option>)}
                    </select>
                  </>
                ) : <p className="text-xs text-muted">All header and footer sections are on the page.</p>}
                {view !== "chrome" && <p className="mt-2 text-[11px] text-muted">Install plugins to get more sections, e.g. B2B quote form, reviews, WhatsApp.</p>}
              </div>
            </div>
            </>
          )}
        </aside>

        {/* ---------------------------------------------------------------- centre: live preview */}
        <main ref={pane} className="min-w-0 flex-1 overflow-y-auto overflow-x-hidden p-6" aria-label="Preview">
          <div className="mx-auto w-fit overflow-hidden rounded-card border border-line bg-white shadow-sm">
            <div className="@container" style={{ width: WIDTHS[device], zoom: scale, transform: "translateZ(0)", ...style }}>
              {shown(top).map(block)}
              {body ? shown(body).map(block) : <div className="flex h-64 items-center justify-center border-y border-dashed text-sm" style={{ borderColor: "var(--store-border)", color: "var(--store-muted)" }}>Page content</div>}
              {body && body.length > 0 && body.every((s) => s.hidden) && <p className="p-16 text-center text-muted">All sections on this page are hidden.</p>}
              {shown(bottom).map(block)}
            </div>
          </div>
        </main>

        {/* ---------------------------------------------------------------- right: settings of selected section */}
        <aside className="hidden w-[340px] shrink-0 flex-col overflow-y-auto border-l border-line bg-surface xl:flex">
          {wide && (settingsPane ?? <Empty icon="layers" text="Select a section in the list or click it in the preview to edit it." />)}
        </aside>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ publish history */
function HistoryPanel({ versions, live, busy, onLoad }: { versions: ThemeVersionInfo[]; live: number; busy: boolean; onLoad: (v: number) => void }) {
  const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <p className="border-b border-line px-4 py-3 text-xs text-muted">Every time you publish, a copy is kept here (the last 20). Load one to edit it, then publish to make it live again.</p>
      <ol className="flex-1 overflow-y-auto p-2" aria-label="Published versions">
        {versions.map((v) => (
          <li key={v.version} className="flex items-start gap-2 rounded-control px-2.5 py-2.5 hover:bg-subtle">
            <Icon name="history" size={15} className="mt-0.5 shrink-0 text-muted" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-sm font-semibold">
                Version {v.version}
                {v.version === live && <span className="rounded bg-ok-50 px-1.5 text-[10px] font-semibold text-ok">Live</span>}
              </div>
              <div className="text-xs text-muted">{when(v.publishedAt)}{v.byName ? ` · ${v.byName}` : ""}</div>
              {v.note && <div className="text-xs text-muted">{v.note}</div>}
            </div>
            {v.version !== live && (
              <button onClick={() => onLoad(v.version)} disabled={busy} className="shrink-0 text-[13px] font-semibold text-teal-700 disabled:opacity-40">Load</button>
            )}
          </li>
        ))}
        {versions.length === 0 && <li className="p-4 text-center text-sm text-muted">Nothing published yet. Your first publish appears here.</li>}
      </ol>
    </div>
  );
}

/* ------------------------------------------------------------------ page picker */
function PagePicker({ view, pages, onOpen, onAdd }: { view: EditorView; pages: CustomPage[]; onOpen: (v: EditorView) => void; onAdd: () => void }) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="sr-only">Page to edit</span>
      <Icon name="files" size={16} className="text-muted" />
      <select value={view} onChange={(e) => (e.target.value === "__add" ? onAdd() : onOpen(e.target.value as EditorView))}
        className="h-9 max-w-[220px] rounded-control border border-control bg-surface px-2 text-sm font-semibold">
        <optgroup label="Store">
          <option value="home">Home page</option>
          <option value="chrome">Header &amp; footer</option>
          {PAGE_KINDS.map((k) => <option key={k} value={k}>{PAGE_KIND_LABELS[k]}</option>)}
        </optgroup>
        {pages.length > 0 && <optgroup label="Your pages">{pages.map((p) => <option key={p.id} value={`custom:${p.id}`}>{p.title}</option>)}</optgroup>}
        <option value="__add">+ Add a page…</option>
      </select>
    </label>
  );
}

function AddPagePanel({ existing, full, onPick, onCancel }: { existing: CustomPage[]; full: boolean; onPick: (p: PagePreset) => void; onCancel: () => void }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <h2 className="font-semibold">Add a page</h2>
        <button onClick={onCancel} className="text-sm font-semibold text-muted hover:text-ink">Cancel</button>
      </div>
      {full ? <p className="p-4 text-sm text-muted">You have {MAX_PAGES} pages, the most a store can have. Delete one to add another.</p> : (
        <ul className="flex-1 overflow-y-auto p-2">
          {[...PAGE_PRESETS, BLANK_PAGE].map((p) => {
            const has = existing.some((x) => x.handle === p.handle);
            return (
              <li key={p.handle}>
                <button onClick={() => onPick(p)} className="flex w-full flex-col gap-0.5 rounded-control px-3 py-2.5 text-left hover:bg-subtle">
                  <span className="flex items-center gap-2 text-sm font-semibold"><Icon name={p === BLANK_PAGE ? "file-plus" : "file"} size={15} className="text-teal-700" />{p.title}{has && <span className="text-[11px] font-normal text-muted">(adds another copy)</span>}</span>
                  <span className="pl-6 text-xs text-muted">{p.description}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <p className="border-t border-line p-3 text-[11px] text-muted">Pages start with ready-made text from your store details. Change anything before you publish.</p>
    </div>
  );
}

function PageSettings({ page, others, onChange, onDelete }: { page: CustomPage; others: CustomPage[]; onChange: (p: Partial<CustomPage>) => void; onDelete: () => void }) {
  const [handle, setHandle] = useState(page.handle);
  useEffect(() => setHandle(page.handle), [page.handle]);
  const clean = toHandle(handle);
  const error = !HANDLE_RE.test(clean) ? "Use letters, numbers and dashes." : others.some((p) => p.handle === clean) ? "Another page already uses this address." : "";
  return (
    <details className="border-b border-line" open={page.title === "New page"}>
      <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-semibold"><span className="flex items-center gap-2"><Icon name="settings" size={15} className="text-muted" />Page settings</span><Icon name="chevron-down" size={15} className="text-muted" /></summary>
      <div className="flex flex-col gap-3 px-4 pb-4">
        <label className="flex flex-col gap-1 text-[13px] font-medium text-ink-2">Page title
          <input value={page.title} maxLength={80} onChange={(e) => onChange({ title: e.target.value })} className="h-10 rounded-control border border-control px-3 text-sm font-normal" />
        </label>
        <label className="flex flex-col gap-1 text-[13px] font-medium text-ink-2">Address
          <span className="flex items-center rounded-control border border-control text-sm font-normal">
            <span className="pl-3 text-muted">/pages/</span>
            <input value={handle} maxLength={40} onChange={(e) => setHandle(e.target.value)} onBlur={() => { if (!error) onChange({ handle: clean }); else setHandle(page.handle); }} className="h-10 min-w-0 flex-1 rounded-control px-1 outline-none" />
          </span>
          {error ? <span className="text-xs font-normal text-bad">{error}</span> : <span className="text-xs font-normal text-muted">Changing it breaks old links to this page.</span>}
        </label>
        <label className="flex flex-col gap-1 text-[13px] font-medium text-ink-2">Search engine description
          <textarea value={page.description ?? ""} maxLength={300} rows={2} onChange={(e) => onChange({ description: e.target.value })} className="rounded-control border border-control px-3 py-2 text-sm font-normal" />
        </label>
        <button onClick={onDelete} className="inline-flex items-center gap-1.5 self-start text-[13px] font-semibold text-bad"><Icon name="trash" size={14} /> Delete page</button>
      </div>
    </details>
  );
}

/* ------------------------------------------------------------------ theme settings */
function ThemePanel({ draft, commit }: { draft: EditorDraft; commit: (fn: (d: EditorDraft) => EditorDraft) => void }) {
  return (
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
          {FONT_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1.5 text-sm">
        <span>Card style</span>
        <select value={draft.tokens.cardStyle} onChange={(e) => commit((d) => ({ ...d, tokens: { ...d.tokens, cardStyle: e.target.value as ThemeTokens["cardStyle"] } }))} className="h-10 rounded-control border border-control bg-surface px-2">
          {CARD_STYLE_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </label>
      <div className="border-t border-line pt-4">
        <SingleImageField purpose="logo" label="Browser tab icon (favicon)"
          value={draft.brand.faviconUrl ? { url: draft.brand.faviconUrl } : null}
          hint="A square image, at least 64 × 64 px. Shown in browser tabs and bookmarks."
          onChange={(img) => commit((d) => ({ ...d, brand: img ? { faviconId: img.id, faviconUrl: img.url } : {} }))} />
      </div>
      <p className="text-xs text-muted">Text colours are checked for contrast when you publish (WCAG AA) in production.</p>
    </div>
  );
}

function Empty({ icon, text }: { icon: IconName; text: string }) {
  return <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center text-sm text-muted"><Icon name={icon} size={28} />{text}</div>;
}
