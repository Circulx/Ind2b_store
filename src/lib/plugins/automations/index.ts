import "server-only";
import { abandonedCart } from "./abandoned-cart";
import { productReviews } from "./product-reviews";
import type { PluginAutomation } from "./types";

/** Built-in plugins that run code in the background, by plugin id. */
export const AUTOMATIONS: Record<string, PluginAutomation> = Object.fromEntries([abandonedCart, productReviews].map((a) => [a.appId, a]));

export type { PluginEvent, PluginEventType, PluginContext, JobResult, PluginAutomation } from "./types";
