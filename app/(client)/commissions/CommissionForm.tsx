"use client";
import { useEffect, useRef, useState } from "react";
import { useHydrated } from "@/components/useHydrated";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight, MessageCircle } from "lucide-react";
import { PaintingImage } from "@/components/ArtworkImage";
import type { Painting } from "@/app/actions/gallery";
import { studio } from "@/lib/studio-content";
import { whatsappLink } from "@/lib/studio/rules";
import { submitCommission } from "./actions";

export default function CommissionForm({ art, missing, base }: { art: Painting | null; missing: boolean; base?: string }) {
  const hydrated = useHydrated();
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState("");
  const [reference, setReference] = useState(missing ? "expired" : art ? "active" : "none");
  const current = reference === "active" ? art : null;
  const url = current && base ? new URL("/artwork/" + encodeURIComponent(current.id), base).href : undefined;
  const notice = useRef<HTMLDivElement>(null);
  const feedback = useRef<HTMLParagraphElement>(null);

  // Wait until React has committed the message and re-enabled the fieldset.
  useEffect(() => {
    if (state === "done" || error) feedback.current?.focus();
    else if (reference === "expired" && art) notice.current?.focus();
  }, [state, error, reference, art]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state !== "idle" || reference === "expired") return;
    const data = new FormData(event.currentTarget);
    setState("sending");
    setError("");
    try {
      const result = await submitCommission(data);
      if (result.success) {
        setState("done");
        return;
      }
      if (result.expired) {
        setReference("expired");
      } else {
        setError(result.error || "Please try again.");
      }
    } catch {
      setError("Connection interrupted. Your details are still here. Please try again.");
    } finally {
      setState(previous => previous === "done" ? previous : "idle");
    }
  }
  return <div className="wrap commissions">
    <Link className="text-link" href="/#collection"><ArrowLeft size={16}/> Gallery</Link>
    <div className="commission-layout">
      <section>
        <h1>Commission a painting</h1>
        <p className="story">Tell {studio.artistName} about your idea, from a favourite colour to the space where the painting will hang.</p>
        {current && <div className="reference">
          <div className="mini"><PaintingImage art={current} eager/></div>
          <div>Inspired by<br/><Link className="text-link" href={"/artwork/" + encodeURIComponent(current.id)}>{current.title}</Link></div>
        </div>}
        {reference === "expired" && <div role="alert" tabIndex={-1} ref={notice} className="expired">
          <p>This painting is unavailable. Nothing has been sent.</p>
          <button className="text-link" type="button" onClick={() => {
            setReference("none");
            window.history.replaceState(null, "", "/commissions");
          }}>Continue without this painting</button>
        </div>}
        <a className="chat" target="_blank" rel="noopener noreferrer" href={whatsappLink(studio.whatsApp, current?.title, url)}>
          <MessageCircle size={19}/> Enquire on WhatsApp <ArrowUpRight size={16}/>
        </a>
        <p className="metadata">Opens an editable draft in WhatsApp.</p>
      </section>
      {state === "done" ? <section className="paper" role="status">
        <h2>Enquiry received</h2>
        <p ref={feedback} tabIndex={-1} className="story">Thank you for sharing your idea. Kavita can review your request and reply by email.</p>
        <Link className="text-link" href="/#collection">Return to the gallery</Link>
      </section> : <form method="post" className="paper" onSubmit={submit} aria-busy={state === "sending"}>
        <fieldset className="fields" disabled={state === "sending"}>
          <h2>Send an enquiry</h2>
          {current && <input type="hidden" name="artwork" value={current.id}/>}
          <label hidden>Website<input tabIndex={-1} name="website" autoComplete="off"/></label>
          <label>Your name<input required name="name" autoComplete="name" maxLength={100}/></label>
          <label>Email address for replies<input required type="email" name="email" autoComplete="email" maxLength={254}/></label>
          <label>Dimensions (optional)<input name="requestedSize" maxLength={100} placeholder="For example, 24 × 36 inches"/></label>
          <label>Your idea<textarea name="details" rows={4} maxLength={3000} required placeholder="Subject, colours, occasion or timeline…"/></label>
          <p className="metadata">Only the studio receives this form. Kavita uses your details to review your request and reply by email.</p>
          {error && <p ref={feedback} tabIndex={-1} role="alert" className="issue">{error}</p>}
          {reference === "expired" && <button type="button" className="text-link" onClick={() => notice.current?.focus()}>Review unavailable painting</button>}
          <button className="primary" disabled={!hydrated || state === "sending" || reference === "expired"}>{state === "sending" ? "Sending…" : "Send enquiry"}</button>
        </fieldset>
      </form>}
    </div>
  </div>;
}
