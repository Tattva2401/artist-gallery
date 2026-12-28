"use client";
import { useState } from "react";
import { changeVisibility } from "@/app/admin/(dashboard)/artworks/actions";
import type { Publication } from "@prisma/client";

export default function VisibilityButton({ art }: { art: { id: string; title: string; updatedAt: Date; publication: Publication } }) {
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const archive = art.publication === "DRAFT";
  const label = archive ? "Archive" : art.publication === "PUBLISHED" ? "Hide from gallery" : "Restore draft";
  return <>
    <button className="muted-btn" aria-label={(pending ? "Saving" : label) + " " + art.title} disabled={pending} onClick={async () => {
      const question = archive
        ? "Move this private draft to the archive? You can restore it later."
        : art.publication === "PUBLISHED"
          ? "Hide this painting from the public gallery? It will become a private draft."
          : "Restore this painting as a private draft? It will stay hidden until you publish it.";
      if (!confirm(question)) return;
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
