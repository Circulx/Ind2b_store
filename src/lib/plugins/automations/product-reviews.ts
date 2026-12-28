import "server-only";
import { connectDb } from "../../db/connect";
import { ProductModel, ReviewModel } from "../../db/models";
import { sendEmail } from "../../email";
import { absoluteStoreUrl, storeBrand } from "../../email/brand";
import { reviewRequestEmail } from "../../email/templates";
import { getOrder } from "../../services";
import { num, on, str } from "../registry";
import { cancelJobs, hasActivity, logActivity, scheduleJob } from "../jobs";
import type { PluginAutomation } from "./types";

/**
 * Product Reviews, automatic part: after an order is marked Delivered the shopper gets an email asking them to
 * rate what they bought, plus one reminder. Products they already reviewed are left out; a cancelled or
 * returned order stops the requests. Reviews that follow a request are counted for the collection rate.
 *
 * Job ids: rr:<orderId>:<step>.  Activity types: request_sent, request_reminder, review_received, from_request.
 */
export const APP = "product-reviews";
const DAY = 864e5;
const fill = (t: string, vars: Record<string, string>) => t.replace(/\{\{(\w+)\}\}/g, (m, k: string) => vars[k] ?? m).replace(/\s+/g, " ").trim();

export const productReviews: PluginAutomation = {
  appId: APP,
  on: {
    "order.status": async ({ store, settings }, { order, to }) => {
      if (to === "cancelled" || to === "returned") {
        await cancelJobs(store.id, `rr:${order.id}:`, `Order was ${to}`);
        return;
      }
      if (to !== "delivered" || !on(settings, "requestEmails") || !order.customer.email) return;
      const runAt = new Date(Date.now() + Math.max(0, num(settings, "requestDelayDays")) * DAY);
      await scheduleJob({ id: `rr:${order.id}:1`, storeId: store.id, appId: APP, kind: "request", runAt, payload: { orderId: order.id, step: 1 } });
    },

    "review.submitted": async ({ store }, { review }) => {
      await logActivity({ storeId: store.id, appId: APP, type: "review_received", text: `${review.rating}★ review received${review.verified ? " (verified buyer)" : ""}`, ref: review.id, ...(review.email ? { email: review.email } : {}) });
      if (review.email && (await hasActivity(store.id, APP, { type: "request_sent", email: review.email, since: new Date(Date.now() - 90 * DAY) }))) {
        await logActivity({ storeId: store.id, appId: APP, type: "from_request", text: "Review written after a review request", ref: review.id, email: review.email });
      }
    },
  },

  jobs: {
    request: async ({ store, settings }, job) => {
      const orderId = String(job.payload.orderId ?? "");
      const step = Number(job.payload.step ?? 1);
      if (!on(settings, "requestEmails")) return { status: "skipped", note: "Review requests are switched off" };
      const order = await getOrder(store.id, orderId);
      if (!order) return { status: "skipped", note: "Order no longer exists" };
      if (order.status !== "delivered") return { status: "skipped", note: `Order is ${order.status}, not delivered` };
      const email = order.customer.email.toLowerCase();
      if (!email) return { status: "skipped", note: "Order has no email address" };

      await connectDb();
      const ids = [...new Set(order.lines.map((l) => l.productId))];
      const reviewed = new Set(await ReviewModel.distinct("productId", { storeId: store.id, email, productId: { $in: ids } }));
      const products = (await ProductModel.find({ _id: { $in: ids.filter((id) => !reviewed.has(id)) }, storeId: store.id, status: "active" }, { handle: 1, title: 1 }).lean())
        .map((p) => ({ title: p.title, url: absoluteStoreUrl(store, `/products/${p.handle}#reviews`) }));
      if (!products.length) return { status: "skipped", note: "Everything in this order is already reviewed" };

      const reminder = step > 1;
      const mail = reviewRequestEmail({
        brand: storeBrand(store), name: order.customer.name, orderNumber: order.number, products, reminder,
        subject: (reminder ? "Reminder: " : "") + fill(str(settings, "requestSubject") || "How was your order from {{store}}?", { name: order.customer.name.split(" ")[0] || "", store: store.name, order: `#${order.number}` }),
      });
      await sendEmail({ to: email, ...mail, fromName: store.name, ...(store.settings.email ? { replyTo: store.settings.email } : {}) });
      await logActivity({ storeId: store.id, appId: APP, type: reminder ? "request_reminder" : "request_sent", text: `${reminder ? "Reminder" : "Review request"} sent for order #${order.number} (${products.length} product${products.length === 1 ? "" : "s"})`, ref: order.id, email });

      const reminderDays = Math.max(0, num(settings, "reminderDays"));
      if (!reminder && reminderDays > 0) {
        await scheduleJob({ id: `rr:${order.id}:2`, storeId: store.id, appId: APP, kind: "request", runAt: new Date(Date.now() + reminderDays * DAY), payload: { orderId: order.id, step: 2 } });
      }
      return { status: "done", note: `${reminder ? "Reminder" : "Request"} sent to ${email}` };
    },
  },
};
