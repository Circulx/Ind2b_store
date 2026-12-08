import { notFound } from "next/navigation";
import { getTemplate } from "@/lib/services";
import { demoContext } from "@/lib/storefront/demo";
import { TemplateBuilder } from "@/components/superadmin/template-builder";
import { draftFromTemplate } from "@/components/superadmin/template-draft";

export const metadata = { title: "Edit template" };

/** /superadmin/templates/[id] — edit a store template. Existing stores keep their own copy. */
export default async function EditTemplatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-z][a-z0-9-]{1,39}$/.test(id)) notFound();
  const template = await getTemplate(id);
  if (!template) notFound();
  const ctx = await demoContext(template);
  return <TemplateBuilder mode="edit" templateId={template.id} initial={draftFromTemplate(template)} ctx={ctx} />;
}
