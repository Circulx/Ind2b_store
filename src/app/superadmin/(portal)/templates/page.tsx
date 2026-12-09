import Link from "next/link";
import { listAllStores, listTemplates } from "@/lib/services";
import { Button, ButtonLink, Card, PageHeader, StatusPill } from "@/components/ui";
import { Flash } from "@/components/superadmin/flash";
import { requireSuperAdminPortal } from "@/lib/portals/superadmin";
import { setTemplateActiveAction } from "@/actions/superadmin-portal";

export const metadata = { title: "Templates" };

/** Store templates (MongoDB "templates" collection). Create and edit with the builder (+). */
export default async function Templates({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const [, sp] = await Promise.all([requireSuperAdminPortal(), searchParams]);
  const [stores, TEMPLATES] = await Promise.all([listAllStores(), listTemplates({ includeInactive: true })]);
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Templates"
        subtitle="Stored in MongoDB. Merchants start from one and customise a copy in their page builder. Use + to build a new template with the same sections as the existing catalogue."
        actions={<ButtonLink href="/superadmin/templates/new" size="sm" icon="plus">New template</ButtonLink>}
      />
      <Flash sp={sp} />
      <div className="grid-cols-1 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {TEMPLATES.map((t) => {
          const using = stores.filter((s) => s.templateId === t.id);
          const active = t.active !== false;
          return (
            <Card key={t.id} className="flex flex-col overflow-hidden">
              <div className="flex h-24 items-end gap-2 p-4" style={{ background: t.tokens.background }}>
                {([["primary", t.tokens.primary], ["accent", t.tokens.accent], ["text", t.tokens.text]] as const).map(([role, c]) => (
                  <span key={role} className="size-8 rounded-full border border-black/10" style={{ background: c }} />
                ))}
                <span className="ml-auto flex gap-1.5">
                  {!active && <StatusPill tone="neutral" dot={false}>Hidden</StatusPill>}
                  <StatusPill tone={t.free ? "ok" : "teal"} dot={false}>{t.free ? "Free" : "Pro"}</StatusPill>
                </span>
              </div>
              <div className="flex flex-1 flex-col gap-2 p-4">
                <div className="font-semibold">{t.name}</div>
                <p className="text-sm text-muted">{t.tagline}</p>
                <p className="text-xs capitalize text-muted">Best for: {t.bestFor.join(", ")}</p>
                <p className="text-xs text-muted">{t.sections.length} sections · font {t.tokens.font} · radius {t.tokens.radius}px</p>
                <div className="text-sm">
                  <span className="font-semibold">{using.length} store{using.length === 1 ? "" : "s"}</span>
                  {using.length > 0 && <span className="text-muted">: {using.slice(0, 3).map((s, i) => <span key={s.id}>{i > 0 && ", "}<Link href={`/superadmin/stores/${s.id}`} className="text-teal-700">{s.name}</Link></span>)}{using.length > 3 && ` +${using.length - 3}`}</span>}
                </div>
                <div className="mt-auto flex flex-wrap gap-2 border-t border-line pt-3">
                  <ButtonLink href={`/superadmin/templates/${t.id}`} size="sm" variant="secondary">Edit</ButtonLink>
                  <form action={setTemplateActiveAction}>
                    <input type="hidden" name="templateId" value={t.id} />
                    <input type="hidden" name="active" value={active ? "false" : "true"} />
                    <input type="hidden" name="back" value="/superadmin/templates" />
                    <Button type="submit" size="sm" variant="ghost">{active ? "Hide" : "Show"}</Button>
                  </form>
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
