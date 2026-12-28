import { NextResponse } from "next/server";
import { isCronRequest } from "@/lib/plugins/cron-token";
import { runDueJobs } from "@/lib/plugins/runtime";

/**
 * Runs due plugin jobs (abandoned-cart reminders, review requests). Called every minute by the in-process
 * ticker, or by an external cron with "Authorization: Bearer <CRON_SECRET>".
 */
async function handle(req: Request) {
  if (!isCronRequest(req.headers)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const summary = await runDueJobs();
  return NextResponse.json({ ok: true, ...summary }, { headers: { "Cache-Control": "no-store" } });
}

export const GET = handle;
export const POST = handle;
