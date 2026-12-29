"use client";
import { startTransition, useActionState, useState } from "react";
import { changeInquiry } from "@/app/admin/(dashboard)/commissions/actions";
import { hasKey, inquiryLabels } from "@/lib/studio/rules";

export default function InquiryStatusForm({ id, status, version }: { id: string; status: string; version: string }) {
  const [message, action, pending] = useActionState(changeInquiry, "");
  const [selected, setSelected] = useState(status);
  const feedback = message === "Saved" ? (selected === status ? "Status saved" : "Unsaved changes") : message;
  // React resets native action forms after success, even when a controlled select
  // already has the newly saved value. Dispatch explicitly to preserve the choice.
  return <form action={action} onSubmit={event => {
    event.preventDefault();
    if (pending || selected === status) return;
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  }} className="actions enquiry-controls">
    <input type="hidden" name="id" value={id}/><input type="hidden" name="version" value={version}/>
    <label>Enquiry status<select name="status" value={selected} disabled={pending} onChange={e => setSelected(e.target.value)}>
      {!hasKey(inquiryLabels, selected) && <option value={selected}>Needs review</option>}
      {Object.entries(inquiryLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
    </select></label>
    <button disabled={pending || selected === status} className="primary">{pending ? "Saving…" : "Save status"}</button>
    <span role="status" className={message && message !== "Saved" ? "issue" : "metadata"}>{pending ? "" : feedback}</span>
  </form>;
}
