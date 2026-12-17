import { Field, Input, Select, Textarea } from "@/components/ui";
import type { PluginField } from "@/lib/plugins/registry";

type Values = Record<string, string | number | boolean | undefined>;

/**
 * Renders the inputs for a plugin's settings schema. Used by the super admin plugin form (preset values,
 * prefix "d_") and by the merchant settings page (no prefix), so both always match the schema.
 * Toggles are checkboxes: an unchecked one sends nothing, which the server reads as "off".
 */
export function PluginFieldInputs({ fields, values, prefix = "", idPrefix = "pf" }: { fields: PluginField[]; values: Values; prefix?: string; idPrefix?: string }) {
  return (
    <>
      {fields.map((f) => {
        const name = `${prefix}${f.key}`;
        const id = `${idPrefix}-${f.key}`;
        const v = values[f.key];
        if (f.kind === "toggle") {
          return (
            <label key={f.key} className="flex items-start gap-2.5 text-sm">
              <input type="checkbox" name={name} defaultChecked={v === true || v === "on" || v === "true"} className="mt-1 size-4 accent-teal-600" />
              <span><span className="font-medium">{f.label}</span>{f.hint && <span className="block text-xs text-muted">{f.hint}</span>}</span>
            </label>
          );
        }
        return (
          <Field key={f.key} label={f.label} htmlFor={id} hint={f.hint}>
            {f.kind === "textarea" ? <Textarea id={id} name={name} rows={4} maxLength={f.maxLength} defaultValue={String(v ?? "")} placeholder={f.placeholder} />
              : f.kind === "select" ? <Select id={id} name={name} defaultValue={String(v ?? f.options?.[0]?.value ?? "")}>{f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select>
              : f.kind === "number" ? <Input id={id} name={name} type="number" min={f.min} max={f.max} step={f.step ?? 1} defaultValue={v === undefined ? "" : String(v)} />
              : <Input id={id} name={name} maxLength={f.maxLength} defaultValue={String(v ?? "")} placeholder={f.placeholder} />}
          </Field>
        );
      })}
    </>
  );
}
