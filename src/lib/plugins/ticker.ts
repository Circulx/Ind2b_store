import { cronToken } from "./cron-token";

/**
 * Calls /api/cron/plugin-jobs on this server once a minute, so plugin jobs run without an external cron.
 * Started from src/instrumentation.ts. Set PLUGIN_JOBS_TICKER=off when an external cron calls the route
 * instead (serverless hosts, or several servers where one ticker is enough).
 */
export function startPluginTicker() {
  const g = globalThis as unknown as { __ind2bPluginTicker?: ReturnType<typeof setInterval> };
  if (g.__ind2bPluginTicker) return;
  const url = process.env.PLUGIN_JOBS_URL || `http://127.0.0.1:${process.env.PORT || 3000}/api/cron/plugin-jobs`;
  const tick = async () => {
    try {
      const res = await fetch(url, { method: "POST", headers: { authorization: `Bearer ${cronToken()}` }, signal: AbortSignal.timeout(55_000) });
      if (!res.ok) console.warn(`[plugins] job ticker: ${url} answered ${res.status}`);
    } catch {
      // The server is still starting or restarting; the next tick tries again.
    }
  };
  g.__ind2bPluginTicker = setInterval(tick, 60_000);
  g.__ind2bPluginTicker.unref?.();
}
