"use client";
import { useState } from "react";
import { changeVisibility } from "@/app/admin/(dashboard)/artworks/actions";
import type { Publication } from "@prisma/client";

export default function VisibilityButton({ art }: { art: { id: string; updatedAt: Date; publication: Publication } }) {
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const archive = art.publication === "DRAFT";
  const label = archive ? "Archive" : art.publication === "PUBLISHED" ? "Unpublish" : "Restore draft";
  return <>
    <button className="muted-btn" disabled={pending} onClick={async () => {
      const question = art.publication === "ARCHIVED"
        ? "Restore this painting as a draft?"
        : label + " this painting?";
      if (!confirm(question + " It will be private and can be published again.")) return;
      setPending(true);
      const form = new FormData();
      form.set("id", art.id);
      form.set("version", art.updatedAt.toISOString());
      form.set("publication", archive ? "ARCHIVED" : "DRAFT");
      try { setError(await changeVisibility(form)); }
      catch { setError("Connection failed. Please refresh."); }
      finally { setPending(false); }
    }}>{pending ? "Saving…" : label}</button>
    {error && <span className="issue" role="alert">{error}</span>}
  </>;
}
