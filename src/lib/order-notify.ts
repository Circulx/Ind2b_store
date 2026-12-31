import "server-only";
import type { Order, Store } from "./types";
import { sendEmail } from "./email";
import { absoluteStoreUrl, storeBrand } from "./email/brand";
import { orderConfirmationEmail, orderShippedEmail } from "./email/templates";
import { orderAccessToken, orderViewPath } from "./storefront/order-access";

export async function notifyOrderPlaced(store: Store, order: Order) {
  const token = orderAccessToken(store.id, order.id);
  const trackUrl = absoluteStoreUrl(store, orderViewPath(order.id, token));
  const mail = orderConfirmationEmail({
    brand: storeBrand(store),
    name: order.customer.name,
    orderNumber: order.number,
    total: order.totalPaise,
    paymentLabel: order.payment.method === "cod" ? "Cash on delivery" : "Paid online",
    lines: order.lines.map((l) => ({ label: `${l.title} · ${l.variantTitle} × ${l.qty}`, value: l.unitPricePaise * l.qty })),
    trackUrl,
    trackOrderUrl: absoluteStoreUrl(store, "/track"),
  });
  await sendEmail({
    to: order.customer.email,
    ...mail,
    fromName: store.name,
    ...(store.settings.email ? { replyTo: store.settings.email } : {}),
  }).catch(() => {});
}

export async function notifyOrderShipped(store: Store, order: Order) {
  if (!order.shipping) return;
  const token = orderAccessToken(store.id, order.id);
  const trackUrl = order.shipping.trackingUrl ?? absoluteStoreUrl(store, orderViewPath(order.id, token));
  const mail = orderShippedEmail({
    brand: storeBrand(store),
    name: order.customer.name,
    orderNumber: order.number,
    courier: order.shipping.courier,
    trackingId: order.shipping.trackingId,
    trackUrl,
    orderUrl: absoluteStoreUrl(store, orderViewPath(order.id, token)),
  });
  await sendEmail({
    to: order.customer.email,
    ...mail,
    fromName: store.name,
    ...(store.settings.email ? { replyTo: store.settings.email } : {}),
  }).catch(() => {});
}