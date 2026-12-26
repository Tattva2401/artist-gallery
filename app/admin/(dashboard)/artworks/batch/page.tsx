"use client";
import { useState } from "react";
import Link from "next/link";
import { saveArtwork } from "../actions";
import { maxUploadBytes } from "@/lib/studio/rules";
import { useHydrated } from "@/components/useHydrated";

type Entry = { file: File; status: string; id?: string; outcome: "pending" | "saved" | "skipped" | "failed" };

export default function BatchImport() {
  const hydrated = useHydrated();
  const [queue, setQueue] = useState<Entry[]>([]);
  const [busy, setBusy] = useState(false);
  const count = (value: Entry["outcome"]) => queue.filter(item => item.outcome === value).length;
  const finished = count("saved") + count("skipped");

  async function run() {
    if (busy) return;
    setBusy(true);
    const next = [...queue];
    for (const [index, entry] of next.entries()) {
      if (entry.outcome === "saved" || entry.outcome === "skipped") continue;
      const form = new FormData();
      form.set("image", entry.file);
      next[index] = { ...entry, outcome: "pending", status: "Saving…" };
      setQueue([...next]);
      try {
        if (entry.file.size > maxUploadBytes || !entry.file.size) {
          next[index] = { ...entry, outcome: "failed", status: "Invalid file size. Choose an image up to 12 MB." };
        } else {
          const result = await saveArtwork(form, true);
          next[index] = { ...entry, status: result.id ? "Draft saved" : result.error || "Please retry",
            id: result.id || result.duplicate, outcome: result.id ? "saved" : result.duplicate ? "skipped" : "failed" };
        }
      } catch {
        next[index] = { ...entry, outcome: "failed", status: "Interrupted. Retry to check for a saved copy." };
      }
      setQueue([...next]);
    }
    setBusy(false);
  }
  return <>
    <Link className="text-link" href="/admin/artworks">← Catalogue</Link>
    <div className="workspace-title"><h1>Import paintings</h1></div>
    <section className="paper fields">
      <p>Each new image becomes a private draft. The 26 matching studio files get their confirmed sale status and suggested captions. Review each before publishing.</p>
      <label>Choose images<input type="file" multiple disabled={!hydrated || busy} accept="image/jpeg,image/png,image/webp"
        onChange={e => {
          const added = Array.from(e.target.files || [], (file): Entry => ({ file, status: "Ready", outcome: "pending" }));
          setQueue(previous => [...previous, ...added]);
          e.target.value = "";
        }}/></label>
      {queue.length > 0 && <>
        <progress max={queue.length} value={queue.length - count("pending")} aria-label="Batch progress"/>
        <p role="status">{count("saved")} saved · {count("skipped")} skipped · {count("pending")} pending · {count("failed")} failed</p>
        {finished < queue.length && <button className="primary" disabled={busy} onClick={run}>{busy ? "Importing…" : count("failed") ? "Retry remaining images" : "Save as drafts"}</button>}
        <ul>{queue.map((item, i) => <li className="queue-line" key={i}>
          <span>{item.file.name}</span><span>{item.status}</span>
          {item.outcome === "failed" && <button type="button" className="muted-btn" disabled={busy}
            onClick={() => setQueue(queue.filter((_, index) => index !== i))}>Remove</button>}
          {item.id && <Link href={"/admin/artworks/" + item.id} className="text-link">Review</Link>}
        </li>)}</ul>
      </>}
    </section>
  </>;
}
