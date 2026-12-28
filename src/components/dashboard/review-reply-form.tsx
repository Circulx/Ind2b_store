"use client";

import { useActionState, useState } from "react";
import { Button, Textarea } from "@/components/ui";
import type { FormState } from "@/actions/dashboard";

/** Product Reviews: write, edit or remove the store's public reply under a review. */
export function ReviewReplyForm({ action, reply }: { action: (prev: FormState, fd: FormData) => Promise<FormState>; reply?: string }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(action, undefined);
  const [open, setOpen] = useState(false);
  if (!open) {
    return <Button type="button" size="sm" variant="secondary" onClick={() => setOpen(true)}>{reply ? "Edit reply" : "Reply"}</Button>;
  }
  return (
    <form action={formAction} className="flex w-full flex-col gap-2">
      <Textarea name="reply" defaultValue={reply ?? ""} maxLength={1000} rows={3} aria-label="Your reply" placeholder="Thank the shopper or answer their question. Shown under the review on your store." autoFocus />
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" disabled={pending}>{pending ? "Saving…" : "Save reply"}</Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>Close</Button>
        {state?.ok && <span role="status" className="text-xs text-ok">Saved. Clear the text and save to remove it.</span>}
        {state?.error && <span role="alert" className="text-xs text-bad">{state.error}</span>}
      </div>
    </form>
  );
}
