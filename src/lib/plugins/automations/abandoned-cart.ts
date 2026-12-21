import "server-only";
import { connectDb } from "../../db/connect";
import { CartModel, CustomerModel, DiscountModel, OrderModel, PluginActivityModel, ProductModel } from "../../db/models";
import { sendEmail } from "../../email";
import { absoluteStoreUrl, storeBrand } from "../../email/brand";
import { cartReminderEmail } from "../../email/templates";
import { formatINR } from "../../utils/format";
import { num, on, str } from "../registry";
import { cancelJobs, hasActivity, logActivity, scheduleJob } from "../jobs";
import type { PluginAutomation } from "./types";

/**
 * Abandoned Cart Recovery, automatic part: once a shopper types an email at checkout and leaves, up to three
 * reminder emails go out. Reminders stop when the cart is ordered, emptied or expires, or the shopper opts out.
 * An order placed from a reminded cart is logged as "recovered" with its value.
 *
 * Job ids: ac:<cartId>:<step>.  Activity types: reminder_sent, link_opened, opted_out, recovered.
 */
export const APP = "abandoned-cart";
const HOUR = 36e5;
const fill = (t: string, vars: Record<string, string>) => t.replace(/\{\{(\w+)\}\}/g, (m, k: string) => vars[k] ?? m).replace(/[ \t]+/g, " ").trim();

export const jobPrefix = (cartId: string) => `ac:${cartId}:`;

/** Stops the reminders of one cart: the shopper used the link in the email, or the merchant stopped them. */
export async function optOutCart(storeId: string, cartId: string, by: "shopper" | "merchant" = "shopper") {
  const text = by === "shopper" ? "Shopper stopped the reminders for their cart" : "You stopped the reminders for this cart";
  const cancelled = await cancelJobs(storeId, jobPrefix(cartId), text);
  const known = cancelled > 0 || (await hasActivity(storeId, APP, { type: "reminder_sent", ref: cartId }));
  if (known && !(await hasActivity(storeId, APP, { type: "opted_out", ref: cartId }))) {
    await logActivity({ storeId, appId: APP, type: "opted_out", text, ref: cartId });
  }
}

/** The shopper came back through a reminder link (counted once per cart). */
export async function cartLinkOpened(storeId: string, cartId: string) {
  if (await hasActivity(storeId, APP, { type: "reminder_sent", ref: cartId }) && !(await hasActivity(storeId, APP, { type: "link_opened", ref: cartId }))) {
    await logActivity({ storeId, appId: APP, type: "link_opened", text: "Shopper opened their saved cart from a reminder", ref: cartId });
  }
}

export const abandonedCart: PluginAutomation = {
  appId: APP,
  on: {
    "cart.contact": async ({ store, settings }, e) => {
      if (!on(settings, "autoEmail")) return;
      const wait = Math.max(10, num(settings, "waitMinutes")) * 60_000;
      await scheduleJob({ id: `${jobPrefix(e.cartId)}1`, storeId: store.id, appId: APP, kind: "reminder", runAt: new Date(Date.now() + wait), payload: { cartId: e.cartId, step: 1 } }, { reschedule: true });
    },

    "order.placed": async ({ store }, { order, cartId }) => {
      const email = order.customer.email.toLowerCase();
      if (cartId) await cancelJobs(store.id, jobPrefix(cartId), `Shopper placed order #${order.number}`);
      // Credit the reminder when the order comes from the reminded cart, or from the same shopper within 7 days (other device).
      let ref = cartId && (await hasActivity(store.id, APP, { type: "reminder_sent", ref: cartId })) ? cartId : null;
      if (!ref && email) {
        await connectDb();
        const last = await PluginActivityModel.findOne({ storeId: store.id, appId: APP, type: "reminder_sent", email, createdAt: { $gte: new Date(Date.now() - 7 * 24 * HOUR) } }).sort({ createdAt: -1 }).lean();
        ref = last?.ref ?? null;
        if (ref) await cancelJobs(store.id, jobPrefix(ref), `Shopper placed order #${order.number}`);
      }
      if (!ref || (await hasActivity(store.id, APP, { type: "recovered", ref }))) return;
      await logActivity({ storeId: store.id, appId: APP, type: "recovered", text: `Order #${order.number} placed after a reminder`, ref, email, amountPaise: order.totalPaise });
    },
  },

  jobs: {
    reminder: async ({ store, settings }, job) => {
      const cartId = String(job.payload.cartId ?? "");
      const step = Number(job.payload.step ?? 1);
      const steps = Math.min(3, Math.max(1, Math.round(num(settings, "reminders") || 1)));
      if (!on(settings, "autoEmail")) return { status: "skipped", note: "Automatic reminders are switched off" };
      if (step > steps) return { status: "skipped", note: `Only ${steps} reminder(s) are set up` };

      await connectDb();
      const cart = await CartModel.findOne({ _id: cartId, storeId: store.id }).lean();
      if (!cart) return { status: "skipped", note: "Cart no longer exists (ordered or expired)" };
      if (!cart.items.length) return { status: "skipped", note: "Cart is empty" };
      const wait = Math.max(10, num(settings, "waitMinutes")) * 60_000;
      if (step === 1 && cart.updatedAt.getTime() + wait > Date.now()) {
        return { status: "later", runAt: new Date(cart.updatedAt.getTime() + wait), note: "Shopper was still shopping; waiting" };
      }
      if (await hasActivity(store.id, APP, { type: "opted_out", ref: cartId })) return { status: "skipped", note: "Shopper stopped the reminders" };

      const customer = cart.customerId ? await CustomerModel.findOne({ _id: cart.customerId, storeId: store.id }).lean() : null;
      const email = (cart.contact?.email || customer?.email || "").toLowerCase();
      if (!email) return { status: "skipped", note: "No email address for this cart" };
      if (await OrderModel.exists({ storeId: store.id, "customer.email": email, createdAt: { $gte: cart.updatedAt } })) {
        return { status: "skipped", note: "Shopper has ordered since" };
      }

      const products = new Map((await ProductModel.find({ _id: { $in: cart.items.map((i) => i.productId) }, storeId: store.id, status: "active" }).lean()).map((p) => [p._id, p]));
      const items: { label: string; value: string }[] = [];
      let totalPaise = 0;
      for (const i of cart.items) {
        const p = products.get(i.productId);
        const v = p?.variants.find((x) => x.id === i.variantId);
        if (!p || !v) continue;
        totalPaise += v.pricePaise * i.qty;
        items.push({ label: `${p.title}${v.title && v.title !== "Default" ? ` (${v.title})` : ""} × ${i.qty}`, value: formatINR(v.pricePaise * i.qty) });
      }
      if (!items.length) return { status: "skipped", note: "Products in the cart are no longer for sale" };

      const last = step >= steps;
      const code = str(settings, "offerCode").toUpperCase();
      const offerCode = code && (!on(settings, "offerLastOnly") || last) && (await DiscountModel.exists({ storeId: store.id, code, active: true })) ? code : "";
      const name = cart.contact?.name || customer?.name || "";
      const vars = { name: name.split(" ")[0] || "there", store: store.name, items: items.map((i) => i.label.replace(/ × \d+$/, "")).slice(0, 3).join(", ") + (items.length > 3 ? ` and ${items.length - 3} more` : "") };
      const mail = cartReminderEmail({
        brand: storeBrand(store),
        subject: fill(str(settings, "emailSubject") || "Your cart at {{store}} is waiting", vars),
        message: fill(str(settings, "emailMessage"), vars),
        items, total: formatINR(totalPaise), offerCode,
        ctaUrl: absoluteStoreUrl(store, `/recover/${cartId}`),
        stopUrl: absoluteStoreUrl(store, `/recover/${cartId}?stop=1`),
      });
      await sendEmail({ to: email, ...mail, fromName: store.name, ...(store.settings.email ? { replyTo: store.settings.email } : {}) });
      await logActivity({ storeId: store.id, appId: APP, type: "reminder_sent", text: `Reminder ${step} of ${steps} sent${offerCode ? ` with code ${offerCode}` : ""}`, ref: cartId, email, amountPaise: totalPaise });
      if (!last) {
        await scheduleJob({ id: `${jobPrefix(cartId)}${step + 1}`, storeId: store.id, appId: APP, kind: "reminder", runAt: new Date(Date.now() + Math.max(1, num(settings, "repeatHours")) * HOUR), payload: { cartId, step: step + 1 } });
      }
      return { status: "done", note: `Reminder ${step} of ${steps} sent to ${email}` };
    },
  },
};
