"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";

const EVERY_S = 30;
/** Refreshing counts as activity on the server, so it stops when nobody is using the page: the 2-hour idle sign-out keeps working. */
const IDLE_MS = 10 * 60_000;

/** Reloads the page's data every 30 seconds while the tab is visible and in use. */
export function AutoRefresh() {
  const router = useRouter();
  const [on, setOn] = useState(true);
  const [idle, setIdle] = useState(false);
  const used = useRef(0);

  useEffect(() => {
    used.current = Date.now();
    const touch = () => { used.current = Date.now(); setIdle(false); };
    const events = ["pointerdown", "pointermove", "keydown", "scroll"] as const;
    events.forEach((e) => window.addEventListener(e, touch, { passive: true }));
    return () => events.forEach((e) => window.removeEventListener(e, touch));
  }, []);
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - used.current > IDLE_MS) { setIdle(true); return; }
      router.refresh();
    }, EVERY_S * 1000);
    return () => clearInterval(t);
  }, [on, router]);

  const live = on && !idle;
  return (
    <button type="button" onClick={() => { used.current = Date.now(); setIdle(false); if (!on) router.refresh(); setOn((v) => !v); }} aria-pressed={on}
      className="inline-flex h-11 items-center gap-2 rounded-control border border-control bg-surface px-[18px] text-sm font-semibold hover:bg-subtle">
      <span className={`size-2 rounded-full ${live ? "bg-ok" : "bg-neutral-700"}`} />{live ? `Live · every ${EVERY_S} s` : "Paused"}<Icon name="clock" size={15} className="text-muted" />
    </button>
  );
}
