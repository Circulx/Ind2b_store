/** Runs once when a server instance starts (Next.js instrumentation hook). */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.PLUGIN_JOBS_TICKER === "off") return;
  const { startPluginTicker } = await import("./lib/plugins/ticker");
  startPluginTicker();
}
