import { demoContext } from "@/lib/storefront/demo";
import { TemplateBuilder } from "@/components/superadmin/template-builder";
import { defaultTemplateDraft } from "@/components/superadmin/template-draft";

export const metadata = { title: "New template" };

/** /superadmin/templates/new — create a store template with the same sections as the existing catalogue. */
export default async function NewTemplatePage() {
  const draft = defaultTemplateDraft();
  const ctx = await demoContext({
    id: "new", name: "New template", tagline: "", bestFor: ["other"], free: true,
    tokens: draft.tokens, sections: draft.sections,
  });
  return <TemplateBuilder mode="create" initial={draft} ctx={ctx} />;
}
