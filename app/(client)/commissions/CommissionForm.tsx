"use client";
import { useState } from "react";
import Link from "next/link";
import { submitCommission } from "./actions";

export default function CommissionForm({ artwork }: { artwork?: string }) {
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState("");
  if (state === "done") return <section className="paper" role="status">
    <h2>Enquiry received</h2>
    <p className="story">Thank you for sharing your idea. Kavita can now review your request and reply by email.</p>
    <Link className="text-link" href="/">Return to the gallery</Link>
  </section>;

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state === "sending") return;
    setState("sending");
    setError("");
    try {
      const result = await submitCommission(new FormData(event.currentTarget));
      if (result.success) { setState("done"); return; }
      setError(result.error || "Please try again.");
    } catch {
      setError("Connection interrupted. Your details are still here. Please try again.");
    }
    setState("idle");
  }

  return <form className="paper fields" onSubmit={submit}>
    <h2>Send an enquiry</h2>
    {artwork && <input type="hidden" name="artwork" value={artwork}/>}
    <label hidden>Website<input tabIndex={-1} name="website" autoComplete="off"/></label>
    <label>Your name<input required name="name" autoComplete="name" maxLength={100}/></label>
    <label>Email address<input required type="email" name="email" autoComplete="email" maxLength={254}/></label>
    <label>Dimensions (optional)<input name="requestedSize" maxLength={100} placeholder="For example, 24 × 36 inches"/></label>
    <label>Your idea<textarea name="details" rows={5} maxLength={3000} required placeholder="Subject, colours, occasion or timeline…"/></label>
    <p className="metadata">The studio uses these details to review your request and contact you about the commission.</p>
    {error && <p role="alert" className="issue">{error}</p>}
    <button className="primary" disabled={state === "sending"}>{state === "sending" ? "Sending…" : "Send enquiry"}</button>
  </form>;
}
