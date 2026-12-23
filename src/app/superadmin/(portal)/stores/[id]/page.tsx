import Link from "next/link";
import { notFound } from "next/navigation";
import { getStore, getUser, listApps, listOrders, listPlans, listProducts, listThemeVersions } from "@/lib/services";
import { storeTimeline } from "@/lib/security/audit";
import { previewToken } from "@/lib/storefront/preview";
import { storeCounts } from "@/lib/services/platform";
import { Button, Card, Input, PageHeader, Select, StatusPill, Table, Td, Th, buttonClass, formatINR } from "@/components/ui";
import { Icon } from "@/components/ui/icon";
import { ActionButton, CardHead, DetailList, Empty, KYC_TONE, STORE_TONE, fmtDate, fmtDateTime, hideBelow } from "@/components/superadmin/bits";
import { Flash } from "@/components/superadmin/flash";
import { DeleteStoreForm, EditStoreForm, TransferStoreForm } from "@/components/superadmin/forms";
import { ORDER_STATUS } from "@/lib/types";
import { KYC_KINDS } from "@/lib/media/kyc";
import { storeLink } from "@/lib/portals/admin";
import { requireSuperAdminPortal } from "@/lib/portals/superadmin";
import { activeReveal } from "@/lib/security/privacy";
import { RevealPanel, Sealed } from "@/components/superadmin/sealed";
import { decideStoreKycAction, setStorePlanAction, setStoreStatusAction, storeAppAction, storeDomainAction, storeThemeVersionAction } from "@/actions/superadmin-portal";

export const metadata = { title: "Store" };

/** One store with complete control: details, status, plan, KYC, domain, plugins, ownership and deletion. */
export default async function StoreControl({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const [session, { id }, sp] = await Promise.all([requireSuperAdminPortal(), params, searchParams]);
  const store = await getStore(id);
  if (!store) notFound();
  const [orders, products, owner, counts, apps, plans, reveal, versions, timeline] = await Promise.all([
    listOrders(store.id), listProducts(store.id), getUser(store.ownerId), storeCounts(store.id), listApps({ includeInReview: true }), listPlans(),
    activeReveal(session, store.id), listThemeVersions(store.id), storeTimeline(store.id),
  ]);
  const root = process.env.ROOT_DOMAIN && process.env.ROOT_DOMAIN !== "localhost" ? process.env.ROOT_DOMAIN : "ind2b.com";
  // Support can look at a store that is not launched yet through a short preview link (1 hour).
  const viewHref = store.status === "setup" ? `${storeLink(store.slug)}/preview?t=${previewToken(store.id, 3600)}` : storeLink(store.slug);
  const show = !!reveal;                                    // merchant data of this store revealed for this session
  const here = `/superadmin/stores/${store.id}`;
  const gmv = orders.filter((o) => o.status !== "cancelled" && o.status !== "returned").reduce((a, o) => a + o.totalPaise, 0);
  const statusOf = (appId: string) => apps.find((a) => a.id === appId)?.status ?? "published";

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow={<Link href="/superadmin/stores" className="text-teal-700">← Stores</Link>}
        title={<span className="flex flex-wrap items-center gap-3">{store.name}<StatusPill tone={STORE_TONE[store.status]!}>{store.status}</StatusPill></span>}
        subtitle={<span className="break-all font-mono text-sm">{store.slug}.{root}{store.customDomain?.status === "verified" ? ` · ${store.customDomain.host}` : ""}</span>}
        actions={<>
          <a href={viewHref} target="_blank" rel="noopener" className={buttonClass("secondary", "md")}><Icon name="eye" size={17} />{store.status === "setup" ? "Preview storefront" : "View storefront"}</a>
          <Link href={`/superadmin/orders?store=${store.id}`} className={buttonClass("secondary", "md")}><Icon name="receipt" size={17} />Orders</Link>
        </>} />
      <Flash sp={sp} />

      <div className="grid-cols-1 grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        {/* ------------------------------------------------ left */}
        <div className="flex min-w-0 flex-col gap-5">
          <Card className="p-4 sm:p-5">
            <DetailList rows={[
              ["Store ID", <span key="i" className="font-mono">{store.id}</span>],
              ["Owner", owner ? <Link key="o" href={`/superadmin/users/${owner.id}`} className="text-teal-700">{owner.name} · {owner.email}</Link> : <span key="o" className="font-mono">{store.ownerId}</span>],
              ["Custom domain", store.customDomain ? `${store.customDomain.host} (${store.customDomain.status})` : "—"],
              ["Category", <span key="c" className="capitalize">{store.category}</span>],
              ["Plan", <span key="p" className="capitalize">{store.plan}</span>],
              ["Template", `${store.templateId} · published v${store.theme.version}${store.draftTheme ? " · unpublished draft" : ""}`],
              ["KYC", <StatusPill key="k" tone={KYC_TONE[store.kyc]!}>{store.kyc.replace("_", " ")}</StatusPill>],
              ["Payments", Object.entries(store.settings.payments).filter(([, v]) => v).map(([k]) => k.toUpperCase()).join(" · ") || "None"],
              ["Contents", `${counts.products} products · ${counts.orders} orders · ${counts.discounts} discount codes · ${counts.shoppers} shopper accounts · ${counts.subscribers} subscribers · ${counts.quotes} quote requests`],
              ["GMV", <Sealed key="g" show={show} value={gmv} kind="money">{formatINR(gmv)}</Sealed>],
              ["Created", fmtDate(store.createdAt)],
              ["Launched", store.launchedAt ? fmtDateTime(store.launchedAt) : "Not launched yet (shoppers see “Opening soon”)"],
            ]} />
          </Card>

          {show
            ? <EditStoreForm storeId={store.id} values={{ name: store.name, category: store.category, email: store.settings.email, phone: store.settings.phone, address: store.settings.address, state: store.settings.state, gstin: store.settings.gstin ?? "" }} />
            : (
              <Card className="p-4 sm:p-5">
                <h2 className="font-semibold">Store details</h2>
                <p className="mt-1 text-sm text-muted">The store&apos;s contact email, phone, address and GSTIN are encrypted. Use <b className="text-ink">Reveal merchant data</b> to view or edit them.</p>
              </Card>
            )}

          <Card>
            <CardHead title={`Plugins (${store.installedApps.length} installed)`} sub="Install or remove any plugin on this store. Removing a plugin also removes its page sections." />
            <ul className="divide-y divide-line-soft border-t border-line">
              {apps.map((a) => {
                const installed = store.installedApps.includes(a.id);
                const status = statusOf(a.id);
                return (
                  <li key={a.id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium">{a.name}</div>
                      <div className="text-xs text-muted">{a.developer} · {a.pricing}{status !== "published" && ` · ${status.replace("_", " ")}`}</div>
                    </div>
                    {installed
                      ? <ActionButton action={storeAppAction} fields={{ storeId: store.id, appId: a.id, op: "uninstall", back: here }} label="Remove" variant="danger" confirm={`Remove ${a.name} from ${store.name}?`} />
                      : status === "published"
                        ? <ActionButton action={storeAppAction} fields={{ storeId: store.id, appId: a.id, op: "install", back: here }} label="Install" />
                        : <span className="text-xs text-muted">Not available</span>}
                  </li>
                );
              })}
            </ul>
          </Card>

          <Card>
            <CardHead title="Timeline" sub="Launch, publishes, domain, plan and status changes, newest first." />
            <ol className="divide-y divide-line-soft border-t border-line">
              {timeline.map((t) => (
                <li key={t.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-4 py-2.5 text-sm sm:px-5">
                  <span className="w-36 shrink-0 whitespace-nowrap text-xs text-muted">{fmtDateTime(t.at)}</span>
                  <span className="min-w-0 flex-1">{t.text}</span>
                  <span className="text-xs text-muted">{t.actorName}</span>
                </li>
              ))}
              {timeline.length === 0 && <li className="px-4 py-6 text-center text-sm text-muted sm:px-5">Nothing recorded yet.</li>}
            </ol>
          </Card>

          <Card>
            <CardHead title="Latest orders" action={<Link href={`/superadmin/orders?store=${store.id}`} className="text-sm font-semibold text-teal-700">All {counts.orders}</Link>} />
            <Table>
              <thead><tr><Th>Order</Th><Th className={hideBelow.sm}>Placed</Th><Th>Status</Th><Th right>Total</Th></tr></thead>
              <tbody>
                {orders.slice(0, 8).map((o) => (
                  <tr key={o.id} className="hover:bg-subtle">
                    <Td><Link href={`/superadmin/orders/${o.id}`} className="font-medium text-teal-700">#{o.number}</Link><div className="text-xs text-muted"><Sealed show={show} value={o.customer.name} /></div></Td>
                    <Td className={`whitespace-nowrap text-muted ${hideBelow.sm}`}>{fmtDateTime(o.createdAt)}</Td>
                    <Td><StatusPill tone={ORDER_STATUS[o.status].tone}>{ORDER_STATUS[o.status].label}</StatusPill></Td>
                    <Td right><Sealed show={show} value={o.totalPaise} kind="money">{formatINR(o.totalPaise)}</Sealed></Td>
                  </tr>
                ))}
                {orders.length === 0 && <Empty colSpan={4}>No orders yet.</Empty>}
              </tbody>
            </Table>
          </Card>

          <Card>
            <CardHead title="Products" action={<Link href={`/superadmin/products?store=${store.id}`} className="text-sm font-semibold text-teal-700">Manage {counts.products}</Link>} />
            <Table>
              <thead><tr><Th>Product</Th><Th className={hideBelow.sm}>Collection</Th><Th>Status</Th><Th right>Stock</Th></tr></thead>
              <tbody>
                {products.slice(0, 8).map((p) => (
                  <tr key={p.id}>
                    <Td className="font-medium"><Sealed show={show} value={p.title} /></Td>
                    <Td className={`capitalize text-muted ${hideBelow.sm}`}><Sealed show={show} value={p.collection}>{p.collection.replace(/-/g, " ")}</Sealed></Td>
                    <Td><StatusPill tone={p.status === "active" ? "ok" : "neutral"}>{p.status}</StatusPill></Td>
                    <Td right><Sealed show={show} value={p.variants.reduce((a, v) => a + v.stock, 0)} kind="number" /></Td>
                  </tr>
                ))}
                {products.length === 0 && <Empty colSpan={4}>No products yet.</Empty>}
              </tbody>
            </Table>
          </Card>
        </div>

        {/* ------------------------------------------------ right */}
        <div className="flex min-w-0 flex-col gap-5">
          <RevealPanel storeId={store.id} reveal={reveal} back={here} />
          <Card className="flex flex-col gap-3 p-4 sm:p-5">
            <h2 className="font-semibold">Store status</h2>
            <p className="text-sm text-muted">Suspended stores show an unavailable page and checkout stops. The merchant keeps dashboard access.</p>
            <form action={setStoreStatusAction} className="flex flex-col gap-2.5">
              <input type="hidden" name="storeId" value={store.id} /><input type="hidden" name="back" value={here} />
              <Select name="status" defaultValue={store.status} aria-label="Status">
                <option value="active">Active (live)</option><option value="setup">In setup (not launched)</option><option value="suspended">Suspended</option>
              </Select>
              <Input name="reason" placeholder="Reason (required to suspend; sent to the merchant)" aria-label="Reason" maxLength={500} />
              <Button variant="secondary" className="self-start">Update status</Button>
            </form>
          </Card>

          <Card className="flex flex-col gap-3 p-4 sm:p-5">
            <h2 className="font-semibold">Plan</h2>
            <p className="text-sm text-muted">Takes effect immediately (offline payment, credit, or downgrade).</p>
            <form action={setStorePlanAction} className="flex flex-col gap-2 sm:flex-row">
              <input type="hidden" name="storeId" value={store.id} /><input type="hidden" name="back" value={here} />
              <Select name="plan" defaultValue={store.plan} aria-label="Plan">{plans.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.pricePaise ? `${formatINR(p.pricePaise)}/mo` : "Free"}</option>)}</Select>
              <Button variant="secondary">Save plan</Button>
            </form>
          </Card>

          <Card className="flex flex-col gap-3 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2"><h2 className="font-semibold">KYC</h2><StatusPill tone={KYC_TONE[store.kyc]!}>{store.kyc.replace("_", " ")}</StatusPill></div>
            {store.kycNote && <p className="rounded-control bg-bad-50 p-2.5 text-sm text-bad">Last note: {store.kycNote}</p>}
            <div className="flex flex-wrap gap-2 text-xs">
              {(store.kycDocs ?? []).map((d) => (
                <a key={d.fileId} href={`/api/kyc/${d.fileId}`} className="rounded-control border border-line px-2.5 py-1.5 font-semibold text-teal-700 hover:bg-teal-50">{KYC_KINDS[d.kind]} ↓</a>
              ))}
              {(store.kycDocs ?? []).length === 0 && <span className="text-muted">No documents uploaded.</span>}
            </div>
            <div className="flex flex-wrap gap-2">
              {store.kyc !== "verified" && <ActionButton action={decideStoreKycAction} fields={{ storeId: store.id, decision: "approve", back: here }} label="Approve" variant="primary" confirm={`Mark ${store.name} as KYC verified?`} />}
              {store.kyc !== "not_started" && <ActionButton action={decideStoreKycAction} fields={{ storeId: store.id, decision: "reset", back: here }} label="Reset" confirm="Reset KYC so the merchant submits again?" />}
            </div>
            <form action={decideStoreKycAction} className="flex flex-col gap-2 sm:flex-row">
              <input type="hidden" name="storeId" value={store.id} /><input type="hidden" name="decision" value="reject" /><input type="hidden" name="back" value={here} />
              <Input name="note" required placeholder="Reason for rejection" aria-label="Reason for rejection" />
              <Button variant="danger">Reject</Button>
            </form>
          </Card>

          {store.customDomain && (
            <Card className="flex flex-col gap-3 p-4 sm:p-5">
              <h2 className="font-semibold">Custom domain</h2>
              <p className="break-all font-mono text-sm">{store.customDomain.host} <span className="font-sans text-muted">({store.customDomain.status})</span></p>
              <div className="flex flex-wrap gap-2">
                {store.customDomain.status === "pending"
                  ? <ActionButton action={storeDomainAction} fields={{ storeId: store.id, op: "verify", back: here }} label="Mark verified" variant="primary" confirm={`Serve ${store.name} on ${store.customDomain.host}? Check DNS points to IND2B first.`} />
                  : <ActionButton action={storeDomainAction} fields={{ storeId: store.id, op: "unverify", back: here }} label="Set back to pending" />}
                <ActionButton action={storeDomainAction} fields={{ storeId: store.id, op: "remove", back: here }} label="Remove domain" variant="danger" confirm={`Remove ${store.customDomain.host} from this store?`} />
              </div>
            </Card>
          )}

          <Card>
            <CardHead title="Published designs" sub="The last 20 publishes. Load one as the merchant's draft, or put it live straight away if the store is broken." />
            <ul className="divide-y divide-line-soft border-t border-line">
              {versions.map((v) => (
                <li key={v.version} className="flex flex-wrap items-center gap-2 px-4 py-2.5 sm:px-5">
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium">Version {v.version}{v.version === store.theme.version && <StatusPill tone="ok" className="ml-2">Live</StatusPill>}</div>
                    <div className="text-xs text-muted">{fmtDateTime(v.publishedAt)} · {v.byName || "—"}{v.note ? ` · ${v.note}` : ""}</div>
                  </div>
                  {v.version !== store.theme.version && <>
                    <ActionButton action={storeThemeVersionAction} fields={{ storeId: store.id, version: String(v.version), op: "draft", back: here }} label="As draft" confirm={`Load version ${v.version} as ${store.name}'s draft? Their unpublished changes are replaced.`} />
                    <ActionButton action={storeThemeVersionAction} fields={{ storeId: store.id, version: String(v.version), op: "publish", back: here }} label="Put live" variant="danger" confirm={`Put version ${v.version} live on ${store.name} now? Shoppers see it immediately and the merchant's draft is replaced.`} />
                  </>}
                </li>
              ))}
              {versions.length === 0 && <li className="px-4 py-6 text-center text-sm text-muted sm:px-5">No publishes recorded yet.</li>}
            </ul>
          </Card>

          <TransferStoreForm storeId={store.id} />
          <DeleteStoreForm storeId={store.id} slug={store.slug} />
        </div>
      </div>
    </div>
  );
}
