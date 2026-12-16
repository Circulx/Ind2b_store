"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";

/** Pop-up banner from a storefront-banner plugin. Shown once per browser session, closed with the button or Escape. */
export function BannerPopup({ id, style, children }: { id: string; style: CSSProperties; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const key = `plugin-popup-${id}`;
  useEffect(() => {
    try { if (!sessionStorage.getItem(key)) setOpen(true); } catch { setOpen(true); }
  }, [key]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  function close() {
    setOpen(false);
    try { sessionStorage.setItem(key, "1"); } catch { /* private mode: it just shows again next visit */ }
  }
  if (!open) return null;
  return (
    <div role="dialog" aria-modal="true" aria-label="Offer" className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={close}>
      <div className="relative flex w-full max-w-md flex-col items-center gap-3 rounded-card p-8 text-center text-base shadow-xl" style={style} onClick={(e) => e.stopPropagation()}>
        <button type="button" onClick={close} aria-label="Close" className="absolute right-3 top-2 text-2xl leading-none opacity-80 hover:opacity-100">×</button>
        {children}
      </div>
    </div>
  );
}
