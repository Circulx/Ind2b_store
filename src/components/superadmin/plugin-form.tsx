"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Banner, Button, Card, Field, Input, Select, Textarea } from "@/components/ui";
import { PluginFieldInputs } from "@/components/plugins/field-inputs";
import { PLUGIN_TYPES, PLUGIN_TYPE_IDS } from "@/lib/plugins/registry";
import type { AppDef, PluginType } from "@/lib/types";
import type { PortalState } from "@/actions/superadmin-portal";

const CATEGORIES = [["sales", "Sales"], ["marketing", "Marketing"], ["payments", "Payments"], ["shipping", "Shipping"], ["compliance", "Compliance"], ["support", "Support"], ["b2b", "B2B"]] as const;

/**
 * Create or edit a plugin. Creating picks one of the supported plugin types and presets its values;
 * merchants can then install it and override those values for their own store. Built-in (code) plugins
 * only have their listing text edited here: their behaviour is part of the platform.
 */
export function PluginForm({ action, app }: { action: (prev: PortalState, fd: FormData) => Promise<PortalState>; app?: AppDef }) {
  const [state, formAction, pending] = useActionState<PortalState, FormData>(action, undefined);
  const v = state?.values ?? {};
  const isConfig = !app || app.kind === "config";
  const [type, setType] = useState<PluginType>((v.pluginType as PluginType) || app?.pluginType || "storefront-banner");
  const t = PLUGIN_TYPES[type];
  const presets: Record<string, string | number | boolean | undefined> = { ...t.defaults, ...(app?.defaults ?? {}) };
  for (const f of t.fields) { const raw = v[`d_${f.key}`]; if (raw !== undefined) presets[f.key] = raw; else if (state?.values && f.kind === "toggle") presets[f.key] = false; }
  const val = (k: string, fallback: string) => v[k] ?? fallback;

  return (
    <form action={formAction} className="flex max-w-3xl flex-col gap-5">
      {state?.error && <div role="alert"><Banner tone="warn" icon="alert">{state.error}</Banner></div>}
      <Card className="flex flex-col gap-4 p-5">
        <h2 className="font-semibold">Listing</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Plugin name" htmlFor="name"><Input id="name" name="name" required minLength={2} maxLength={60} defaultValue={val("name", app?.name ?? "")} /></Field>
          {!app && <Field label="Plugin id" htmlFor="id" hint="Optional. Lowercase letters, numbers and dashes. Taken from the name when empty."><Input id="id" name="id" mono maxLength={40} defaultValue={val("id", "")} /></Field>}
          <Field label="Developer" htmlFor="developer"><Input id="developer" name="developer" maxLength={60} defaultValue={val("developer", app?.developer ?? "IND2B")} /></Field>
          <Field label="Category" htmlFor="category">
            <Select id="category" name="category" defaultValue={val("category", app?.category ?? PLUGIN_TYPES[type].category)}>{CATEGORIES.map(([c, l]) => <option key={c} value={c}>{l}</option>)}</Select>
          </Field>
          <Field label="Pricing text" htmlFor="pricing"><Input id="pricing" name="pricing" maxLength={60} defaultValue={val("pricing", app?.pricing ?? "Free")} /></Field>
          <Field label="Listing" htmlFor="status" hint="Published plugins show in every merchant's Plugins page.">
            <Select id="status" name="status" defaultValue={val("status", app?.status === "in_review" ? "in_review" : "published")}><option value="published">Published</option><option value="in_review">Hidden (in review)</option></Select>
          </Field>
        </div>
        <Field label="Short summary" htmlFor="summary"><Input id="summary" name="summary" maxLength={140} defaultValue={val("summary", app?.summary ?? "")} /></Field>
        <Field label="Description" htmlFor="description"><Textarea id="description" name="description" rows={3} maxLength={600} defaultValue={val("description", app?.description ?? "")} /></Field>
      </Card>

      {isConfig ? (
        <Card className="flex flex-col gap-4 p-5">
          <div>
            <h2 className="font-semibold">What the plugin does</h2>
            <p className="text-xs text-muted">Merchants install it and can change every value below for their own store.</p>
          </div>
          <Field label="Plugin type" htmlFor="pluginType" hint={t.summary}>
            {app
              ? <><input type="hidden" name="pluginType" value={type} /><Input id="pluginType" value={t.label} readOnly disabled /></>
              : <Select id="pluginType" name="pluginType" value={type} onChange={(e) => setType(e.target.value as PluginType)}>{PLUGIN_TYPE_IDS.map((k) => <option key={k} value={k}>{PLUGIN_TYPES[k].label}</option>)}</Select>}
          </Field>
          <div key={type} className="flex flex-col gap-4 rounded-card border border-line-soft bg-subtle p-4">
            <h3 className="text-sm font-semibold">Preset values</h3>
            <PluginFieldInputs fields={t.fields} values={presets} prefix="d_" idPrefix={`pp-${type}`} />
          </div>
          {type === "tracking-embed" && (
            <div className="flex flex-col gap-4 rounded-card border border-line-soft bg-subtle p-4">
              <h3 className="text-sm font-semibold">Embed code</h3>
              <p className="text-xs text-muted">Use <code className="font-mono">{"{{id}}"}</code> where the merchant&apos;s own ID goes. Only you can edit this; merchants only type their ID.</p>
              <Field label="Script address (optional)" htmlFor="embed_scriptSrc" hint="Example: https://www.googletagmanager.com/gtag/js?id={{id}}">
                <Input id="embed_scriptSrc" name="embed_scriptSrc" mono maxLength={400} defaultValue={val("embed_scriptSrc", app?.embed?.scriptSrc ?? "")} />
              </Field>
              <Field label="Inline JavaScript (optional)" htmlFor="embed_inlineCode" hint="JavaScript only, no <script> tags.">
                <Textarea id="embed_inlineCode" name="embed_inlineCode" rows={6} className="font-mono" maxLength={4000} defaultValue={val("embed_inlineCode", app?.embed?.inlineCode ?? "")} />
              </Field>
            </div>
          )}
        </Card>
      ) : (
        <Banner tone="info" icon="alert">This is a built-in plugin: its behaviour is part of the platform, so only the listing text and visibility can be changed here. Merchants configure it in their own Plugins page.</Banner>
      )}

      <div className="flex items-center gap-3">
        <Button disabled={pending}>{pending ? "Saving…" : app ? "Save plugin" : "Create plugin"}</Button>
        <Link href="/superadmin/plugins" className="text-sm font-semibold text-muted hover:text-ink">Cancel</Link>
      </div>
    </form>
  );
}


