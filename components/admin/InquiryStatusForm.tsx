"use client";
import { useActionState } from "react";
import { changeInquiry } from "@/app/admin/(dashboard)/commissions/actions";
import { inquiryLabels } from "@/lib/studio/rules";

export default function InquiryStatusForm({ id, status, version }: { id: string; status: string; version: string }) {
  const [message, action, pending] = useActionState(changeInquiry, "");
  return <form action={action} className="actions">
    <input type="hidden" name="id" value={id}/><input type="hidden" name="version" value={version}/>
    <select aria-label="Enquiry status" name="status" defaultValue={status}>
      {Object.entries(inquiryLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
    </select>
    <button disabled={pending} className="primary">{pending ? "Saving…" : "Update"}</button>
    <span role="status">{message}</span>
  </form>;
}
