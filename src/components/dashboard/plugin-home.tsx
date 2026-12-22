import Link from "next/link";
import type { ReactNode } from "react";
import { listProducts, listReviews, loyaltyStats, reviewStats, type PluginSettings, type Store } from "@/lib/services";
import { activityDaily, activityDistinct, activityTotals, countJobs, listActivity, listJobs, type ActivityRow, type JobRow } from "@/lib/plugins/jobs";
import { num, on, str } from "@/lib/plugins/registry";
import { auditProducts } from "@/lib/plugins/seo-audit";
import { BarChart } from "@/components/ui/bar-chart";
import { Button, Card, Icon, KpiCard, Progress, StatusPill, Table, Td, Th, formatINR, formatNumber, type IconName, type Tone } from "@/components/ui";
import { cancelPluginJobAction } from "@/actions/dashboard";
import { storeUrl } from "@/lib/portals/merchant";

/**
 * The tabs of a plugin home (/dashboard/apps/<id>): Overview (numbers, what the plugin does by itself)
 * and Activity (what it did, what is queued). Server components; every query filters on the store.
 */

const DAY = 864e5;
const fmtWhen = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : "–");
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
function dayLabels(days = 14) {
  return Array.from({ length: days }, (_, i) => {
    const d = new Date(Date.now() - (days - 1 - i) * DAY);
    return i % 2 === 1 ? "" : `${d.getDate()}/${d.getMonth() + 1}`;
  });
}
function duration(minutes: number) {
  if (minutes < 60) return plural(minutes, "minute");
  if (minutes < 48 * 60 && minutes % 60 === 0) return plural(minutes / 60, "hour");
  if (minutes % (24 * 60) === 0) return plural(minutes / 1440, "day");
  return `${Math.round(minutes / 6) / 10} hours`;
}

/* ================================================================ building blocks */
const COLS: Record<number, string> = { 3: "xl:grid-cols-3", 4: "xl:grid-cols-4", 5: "xl:grid-cols-5" };

/** A plugin's automatic flow drawn as numbered steps, so merchants see what runs without them. */
export function FlowSteps({ title, active, steps, off }: { title: string; active: boolean; steps: { icon: IconName; title: string; text: ReactNode }[]; off?: ReactNode }) {
  return (
    <Card className="flex flex-col gap-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{title}</h2>
        <StatusPill tone={active ? "ok" : "neutral"}>{active ? "Running" : "Off"}</StatusPill>
      </div>
      {!active && off && <p className="text-sm text-muted">{off}</p>}
      <ol className={`grid gap-3 sm:grid-cols-2 ${COLS[Math.min(5, steps.length)] ?? ""}`}>
        {steps.map((s, i) => (
          <li key={i} className="flex gap-3 rounded-control border border-line-soft p-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-teal-50 text-teal-700"><Icon name={s.icon} size={16} /></span>
            <div className="text-sm">
              <div className="font-semibold"><span className="text-muted">{i + 1}.</span> {s.title}</div>
              <div className="text-muted">{s.text}</div>
            </div>
          </li>
        ))}
      </ol>
    </Card>
  );
}

const ACTIVITY_TONE: Record<string, Tone> = {
  reminder_sent: "info", link_opened: "teal", recovered: "ok", opted_out: "neutral",
  request_sent: "info", request_reminder: "info", review_received: "teal", from_request: "ok", error: "bad",
};
const ACTIVITY_LABEL: Record<string, string> = {
  reminder_sent: "Reminder", link_opened: "Came back", recovered: "Recovered", opted_out: "Stopped",
  request_sent: "Request", request_reminder: "Reminder", review_received: "Review", from_request: "From request", error: "Error",
};

function ActivityList({ rows, empty }: { rows: ActivityRow[]; empty: string }) {
  if (!rows.length) return <p className="p-5 text-sm text-muted">{empty}</p>;
  return (
    <ul className="flex flex-col divide-y divide-line-soft">
      {rows.map((r) => (
        <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 text-sm">
          <StatusPill tone={ACTIVITY_TONE[r.type] ?? "neutral"}>{ACTIVITY_LABEL[r.type] ?? r.type}</StatusPill>
          <span className="min-w-0 flex-1">{r.text}{r.email && <span className="text-muted"> · {r.email}</span>}</span>
          {r.amountPaise ? <span className="font-mono text-xs tabular">{formatINR(r.amountPaise)}</span> : null}
          <span className="text-xs text-muted">{fmtWhen(r.createdAt)}</span>
        </li>
      ))}
    </ul>
  );
}

const JOB_LABEL: Record<string, (j: JobRow) => string> = {
  reminder: (j) => `Cart reminder ${String(j.payload.step ?? 1)}`,
  request: (j) => (Number(j.payload.step ?? 1) > 1 ? "Review reminder" : "Review request"),
};
const JOB_TONE: Record<JobRow["status"], Tone> = { queued: "info", running: "teal", done: "ok", skipped: "neutral", failed: "bad", cancelled: "neutral" };

/* ================================================================ Activity tab */
export async function PluginActivityTab({ store, appId }: { store: Store; appId: string }) {
  const [queued, finished, rows] = await Promise.all([
    listJobs(store.id, appId, ["queued", "running"], 50),
    listJobs(store.id, appId, ["done", "skipped", "failed", "cancelled"], 30),
    listActivity(store.id, appId, 100),
  ]);
  const hasJobs = queued.length + finished.length > 0;
  return (
    <div className="flex flex-col gap-5">
      {hasJobs && (
        <Card>
          <div className="border-b border-line-soft px-5 py-4"><h2 className="font-semibold">Scheduled</h2><p className="text-sm text-muted">Emails this plugin will send by itself. Stop one if you have already contacted the shopper.</p></div>
          {queued.length === 0 ? <p className="p-5 text-sm text-muted">Nothing waiting right now.</p> : (
            <Table>
              <thead><tr><Th>Task</Th><Th>Due</Th><Th>Status</Th><Th right>{" "}</Th></tr></thead>
              <tbody>{queued.map((j) => (
                <tr key={j.id}>
                  <Td>{JOB_LABEL[j.kind]?.(j) ?? j.kind}{j.note && <div className="text-xs text-muted">{j.note}</div>}</Td>
                  <Td>{fmtWhen(j.runAt)}</Td>
                  <Td><StatusPill tone={JOB_TONE[j.status]}>{j.status === "queued" ? "waiting" : j.status}</StatusPill></Td>
                  <Td right>{j.status === "queued" && <form action={cancelPluginJobAction.bind(null, appId, j.id)}><Button size="sm" variant="secondary">Stop</Button></form>}</Td>
                </tr>
              ))}</tbody>
            </Table>
          )}
        </Card>
      )}
      <Card>
        <div className="border-b border-line-soft px-5 py-4"><h2 className="font-semibold">Activity</h2><p className="text-sm text-muted">The last 100 things this plugin did for your store.</p></div>
        <ActivityList rows={rows} empty="Nothing yet. Activity shows up here as soon as the plugin does something." />
      </Card>
      {finished.length > 0 && (
        <Card>
          <div className="border-b border-line-soft px-5 py-4"><h2 className="font-semibold">Finished tasks</h2><p className="text-sm text-muted">Sent, skipped (for example the shopper had already ordered) or failed.</p></div>
          <Table>
            <thead><tr><Th>Task</Th><Th>When</Th><Th>Result</Th></tr></thead>
            <tbody>{finished.map((j) => (
              <tr key={j.id}>
                <Td>{JOB_LABEL[j.kind]?.(j) ?? j.kind}</Td>
                <Td>{fmtWhen(j.runAt)}</Td>
                <Td><StatusPill tone={JOB_TONE[j.status]}>{j.status}</StatusPill>{j.note && <span className="ml-2 text-xs text-muted">{j.note}</span>}</Td>
              </tr>
            ))}</tbody>
          </Table>
        </Card>
      )}
    </div>
  );
}

/* ================================================================ Overview tabs */
export async function PluginOverview({ store, appId, settings }: { store: Store; appId: string; settings: PluginSettings }) {
  if (appId === "abandoned-cart") return <AbandonedCartOverview store={store} settings={settings} />;
  if (appId === "product-reviews") return <ReviewsOverview store={store} settings={settings} />;
  if (appId === "loyalty-points") return <LoyaltyOverview store={store} settings={settings} />;
  if (appId === "seo-booster") return <SeoOverview store={store} />;
  return null;
}

async function AbandonedCartOverview({ store, settings }: { store: Store; settings: PluginSettings }) {
  const since = new Date(Date.now() - 30 * DAY);
  const [t, reminded, waiting, daily, recent] = await Promise.all([
    activityTotals(store.id, "abandoned-cart", since),
    activityDistinct(store.id, "abandoned-cart", "reminder_sent", since),
    countJobs(store.id, "abandoned-cart", "queued"),
    activityDaily(store.id, "abandoned-cart", "reminder_sent", 14),
    listActivity(store.id, "abandoned-cart", 6),
  ]);
  const recovered = t.recovered?.n ?? 0;
  const steps = Math.min(3, Math.max(1, Math.round(num(settings, "reminders") || 1)));
  const wait = Math.max(10, num(settings, "waitMinutes"));
  const gap = Math.max(1, num(settings, "repeatHours"));
  const code = str(settings, "offerCode");
  const codeAt = (i: number) => code && (!on(settings, "offerLastOnly") || i === steps) ? <> with code <b className="font-mono text-ink">{code}</b></> : null;
  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Recovered sales, 30 days" value={formatINR(t.recovered?.paise ?? 0)} icon="rupee" hint={`${plural(recovered, "order")} after a reminder`} />
        <KpiCard label="Carts reminded, 30 days" value={formatNumber(reminded)} icon="cart" hint={`${plural(t.reminder_sent?.n ?? 0, "email")} sent`} />
        <KpiCard label="Recovery rate" value={pct(recovered, reminded)} icon="chart-line" hint={`${plural(t.link_opened?.n ?? 0, "shopper")} came back from an email`} />
        <KpiCard label="Reminders waiting" value={formatNumber(waiting)} icon="clock" hint={<Link href="?tab=activity" className="font-semibold text-teal-700">See schedule</Link>} />
      </div>
      <FlowSteps title="What this plugin does by itself" active={on(settings, "autoEmail")}
        off={<>Automatic emails are off. Carts still appear on <Link href="/dashboard/abandoned-carts" className="font-semibold text-teal-700">Abandoned carts</Link> for you to remind by hand. Switch them on under Settings.</>}
        steps={[
          { icon: "cart", title: "Shopper leaves", text: "They typed their email at checkout and did not pay." },
          ...Array.from({ length: steps }, (_, k) => ({
            icon: "megaphone" as const, title: `Reminder ${k + 1}`,
            text: <>{k === 0 ? `${duration(wait)} after their last change` : `${plural(gap, "hour")} later`}{codeAt(k + 1)}.</>,
          })),
          { icon: "check-circle", title: "Stops by itself", text: "When they order, empty the cart or tap “stop reminders”." },
        ]} />
      <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <Card className="p-5">
          <h2 className="font-semibold">Reminder emails, last 14 days</h2>
          <div className="mt-4"><BarChart values={daily} labels={dayLabels()} label="Reminder emails sent per day" /></div>
        </Card>
        <Card>
          <div className="flex items-center justify-between border-b border-line-soft px-5 py-4"><h2 className="font-semibold">Latest</h2><Link href="?tab=activity" className="text-sm font-semibold text-teal-700">All activity</Link></div>
          <ActivityList rows={recent} empty="No reminders yet. They start once a shopper leaves a cart with their email." />
        </Card>
      </div>
    </div>
  );
}

async function ReviewsOverview({ store, settings }: { store: Store; settings: PluginSettings }) {
  const since = new Date(Date.now() - 30 * DAY);
  const [stats, t, latest, products] = await Promise.all([
    reviewStats(store.id),
    activityTotals(store.id, "product-reviews", since),
    listReviews(store.id),
    listProducts(store.id),
  ]);
  const titles = new Map(products.map((p) => [p.id, p.title]));
  const requests = t.request_sent?.n ?? 0;
  const fromRequests = t.from_request?.n ?? 0;
  const delay = Math.max(0, num(settings, "requestDelayDays"));
  const reminder = Math.max(0, num(settings, "reminderDays"));
  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Average rating" value={stats.count ? <span>{stats.average.toFixed(1)} <span className="text-saffron-600">★</span></span> : "–"} icon="star" hint={`${plural(stats.count, "published review")}`} />
        <KpiCard label="Waiting for you" value={formatNumber(stats.pending)} icon="inbox" hint={<Link href="/dashboard/reviews?status=pending" className="font-semibold text-teal-700">Moderate</Link>} />
        <KpiCard label="Review requests, 30 days" value={formatNumber(requests)} icon="megaphone" hint={`${plural(t.request_reminder?.n ?? 0, "reminder")} sent`} />
        <KpiCard label="Collection rate" value={pct(fromRequests, requests)} icon="chart-line" hint={`${plural(fromRequests, "review")} came from a request`} />
      </div>
      <FlowSteps title="What this plugin does by itself" active={on(settings, "requestEmails")}
        off="Review request emails are off. Shoppers can still review from the product page. Switch the emails on under Settings."
        steps={[
          { icon: "truck", title: "Order delivered", text: "You mark the order Delivered." },
          { icon: "megaphone", title: "Review request", text: delay ? `${plural(delay, "day")} later, for products they have not reviewed.` : "Within a minute, for products they have not reviewed." },
          ...(reminder ? [{ icon: "clock" as const, title: "One reminder", text: `${plural(reminder, "day")} later, only if they still have not reviewed.` }] : []),
          { icon: "check-circle", title: on(settings, "autoApprove") ? "Published" : "You approve", text: on(settings, "autoApprove") ? "Reviews go live straight away. Reply to any of them." : "Reviews wait for you on the Reviews page. Reply to any of them." },
        ]} />
      <div className="grid gap-4 xl:grid-cols-[1fr_1.4fr]">
        <Card className="flex flex-col gap-3 p-5">
          <h2 className="font-semibold">Ratings</h2>
          {[5, 4, 3, 2, 1].map((s) => {
            const n = stats.stars[s - 1] ?? 0;
            return (
              <div key={s} className="grid grid-cols-[3rem_1fr_2.5rem] items-center gap-3 text-sm">
                <span>{s} <span className="text-saffron-600">★</span></span>
                <Progress value={stats.count ? (n / stats.count) * 100 : 0} tone={s >= 4 ? "teal" : s === 3 ? "warn" : "bad"} label={`${s} star reviews`} />
                <span className="text-right font-mono text-xs tabular">{n}</span>
              </div>
            );
          })}
          <p className="text-xs text-muted">{stats.replied} of {stats.count} published reviews have your reply.</p>
        </Card>
        <Card>
          <div className="flex items-center justify-between border-b border-line-soft px-5 py-4"><h2 className="font-semibold">Latest reviews</h2><Link href="/dashboard/reviews" className="text-sm font-semibold text-teal-700">All reviews</Link></div>
          {latest.length === 0 ? <p className="p-5 text-sm text-muted">No reviews yet.</p> : (
            <ul className="flex flex-col divide-y divide-line-soft">
              {latest.slice(0, 5).map((r) => (
                <li key={r.id} className="flex flex-col gap-0.5 px-5 py-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2"><span className="text-saffron-600">{"★".repeat(r.rating)}</span><b>{r.title || "Review"}</b>{r.status === "pending" && <StatusPill tone="warn">waiting</StatusPill>}{r.reply && <StatusPill tone="teal" dot={false}>replied</StatusPill>}</div>
                  <span className="text-xs text-muted">{r.name} · {titles.get(r.productId) ?? "Deleted product"}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

async function LoyaltyOverview({ store, settings }: { store: Store; settings: PluginSettings }) {
  const s = await loyaltyStats(store.id);
  const value = Math.max(0, num(settings, "pointValueRupees"));
  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Shoppers with points" value={formatNumber(s.members)} icon="users" />
        <KpiCard label="Points given" value={formatNumber(s.earned)} icon="star" />
        <KpiCard label="Points used" value={formatNumber(s.redeemed)} icon="receipt" hint={`${pct(s.redeemed, s.earned)} of points given`} />
        <KpiCard label="Open points are worth" value={formatINR(Math.round(s.outstanding * value * 100))} icon="wallet" hint={`${formatNumber(s.outstanding)} points not used yet`} />
      </div>
      <FlowSteps title="What this plugin does by itself" active
        steps={[
          { icon: "user", title: "Shopper signs in", text: "Points need a shopper account on your store." },
          { icon: "star", title: "Earns on every order", text: `${num(settings, "earnPer100")} points per ₹100, added when the order is placed.` },
          { icon: "wallet", title: "Pays with points", text: `Up to ${num(settings, "maxRedeemPct")}% of an order once they have ${num(settings, "minRedeem")} points.` },
          { icon: "undo", title: "Undone on returns", text: "Cancelled or returned orders give used points back and remove earned ones." },
        ]} />
    </div>
  );
}

async function SeoOverview({ store }: { store: Store }) {
  const audit = auditProducts(await listProducts(store.id, { activeOnly: true }));
  return (
    <Card className="flex flex-col gap-3 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Product SEO check</h2>
        <StatusPill tone={audit.score >= 80 ? "ok" : audit.score >= 50 ? "warn" : "bad"}>{audit.score}% of products look good</StatusPill>
      </div>
      {audit.issues.length === 0 && <p className="text-sm text-muted">Every active product has a description, a photo with alt text and a distinct title.</p>}
      <ul className="flex flex-col divide-y divide-line-soft text-sm">
        {audit.issues.map((i) => (
          <li key={i.productId} className="flex flex-col gap-1 py-3">
            <a href={`/dashboard/products/${i.productId}`} className="font-medium text-teal-700">{i.title}</a>
            <ul className="list-disc pl-5 text-xs text-muted">{i.problems.map((p) => <li key={p}>{p}</li>)}</ul>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted">Your sitemap is published at <span className="font-mono">{storeUrl(store)}/sitemap.xml</span> and robots rules at <span className="font-mono">/robots.txt</span>.</p>
    </Card>
  );
}
