import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SectionView, visibleSections } from "@/components/sections";
import { resolveStore, sectionContext } from "@/lib/storefront";
import { fallbackPage, findCustomPage } from "@/lib/theme-content";
import type { Store } from "@/lib/types";

const NOTICES: Record<string, { text: string; ok: boolean }> = {
  "contact:1": { text: "Thanks — your message was sent.", ok: true },
  "contact:0": { text: "Please fill in your name, a valid email, and a short message.", ok: false },
  "contact:limit": { text: "Too many messages from your network. Please try again later.", ok: false },
  "subscribed:1": { text: "You're subscribed. Thank you!", ok: true },
  "subscribed:0": { text: "Please enter a valid email address.", ok: false },
};

/** A page the merchant made in the editor, or a ready-made policy page until they make their own. */
const pageFor = (store: Store, handle: string) => findCustomPage(store.theme, handle) ?? fallbackPage(handle, store);

export async function generateMetadata({ params }: { params: Promise<{ store: string; handle: string }> }): Promise<Metadata> {
  const { store: s, handle } = await params;
  const { store, open } = await resolveStore(s, { closedOk: true });
  const page = pageFor(store, handle);
  if (!page || !open) return {};
  return { title: page.title, ...(page.description ? { description: page.description } : {}) };
}

export default async function CustomPageRoute({ params, searchParams }: { params: Promise<{ store: string; handle: string }>; searchParams: Promise<{ contact?: string; subscribed?: string }> }) {
  const [{ store: slug, handle }, sp] = await Promise.all([params, searchParams]);
  const { store, base } = await resolveStore(slug);
  const page = pageFor(store, handle);
  if (!page) notFound();
  const ctx = await sectionContext(store, base);
  const notice = sp.contact ? NOTICES[`contact:${sp.contact}`] : sp.subscribed ? NOTICES[`subscribed:${sp.subscribed}`] : undefined;
  const sections = visibleSections({ ...store.theme, sections: page.sections }, store.installedApps);
  return (
    <>
      {notice && <p role="status" className={`px-5 py-3 text-center text-sm font-medium ${notice.ok ? "bg-ok-50 text-ok" : "bg-bad-50 text-bad"}`}>{notice.text}</p>}
      {sections.map((s) => <SectionView key={s.id} section={s} ctx={ctx} />)}
    </>
  );
}
