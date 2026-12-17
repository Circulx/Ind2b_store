"use client";

import { useActionState } from "react";
import { Banner, Button, Card } from "@/components/ui";
import { PluginFieldInputs } from "@/components/plugins/field-inputs";
import type { PluginField } from "@/lib/plugins/registry";
import type { FormState } from "@/actions/dashboard";

/** Merchant settings for one installed plugin, built from the plugin's schema. */
export function PluginSettingsForm({ action, fields, values }: { action: (prev: FormState, fd: FormData) => Promise<FormState>; fields: PluginField[]; values: Record<string, string | number | boolean> }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(action, undefined);
  return (
    <form action={formAction} className="flex max-w-2xl flex-col gap-4">
      <Card className="flex flex-col gap-4 p-5">
        <PluginFieldInputs fields={fields} values={values} idPrefix="ps" />
        {fields.map((f) => state?.fieldErrors?.[f.key] ? <p key={f.key} role="alert" className="text-xs text-bad"><b>{f.label}:</b> {state.fieldErrors[f.key]}</p> : null)}
      </Card>
      {state?.error && <div role="alert"><Banner tone="warn" icon="alert">{state.error}</Banner></div>}
      {state?.ok && <p role="status" className="text-sm text-ok">Saved. Your store uses these settings now.</p>}
      <div><Button disabled={pending}>{pending ? "Saving…" : "Save settings"}</Button></div>
    </form>
  );
}
