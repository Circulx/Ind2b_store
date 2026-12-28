import type { Order, OrderStatus, PluginSettings, Store } from "../../types";
import type { PluginJob } from "../jobs";

/** Things that happen in a store that plugins can react to. Emitted after the response (see emitPluginEvent). */
export type PluginEvent =
  | { type: "cart.contact"; cartId: string }
  | { type: "order.placed"; order: Order; cartId?: string | null }
  | { type: "order.status"; order: Order; from: OrderStatus; to: OrderStatus }
  | { type: "review.submitted"; review: { id: string; productId: string; email: string; rating: number; verified: boolean } };

export type PluginEventType = PluginEvent["type"];
export type PluginContext = { store: Store; settings: PluginSettings };

/** What a job handler reports. "later" puts the job back in the queue for `runAt` (not counted as a retry). */
export type JobResult = { status: "done" | "skipped"; note: string } | { status: "later"; runAt: Date; note: string };

/** The code side of a built-in plugin: event listeners and background job handlers. */
export type PluginAutomation = {
  appId: string;
  on?: { [K in PluginEventType]?: (ctx: PluginContext, event: Extract<PluginEvent, { type: K }>) => Promise<void> };
  jobs?: Record<string, (ctx: PluginContext, job: PluginJob) => Promise<JobResult>>;
};
