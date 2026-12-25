"use client";
import { useState } from "react";
import Link from "next/link";
import { saveArtwork } from "../actions";
import { maxUploadBytes } from "@/lib/studio/rules";

type Entry = { file: File; status: string; id?: string; done?: boolean };

export default function BatchImport() {
  const [queue, setQueue] = useState<Entry[]>([]);
  const [busy, setBusy] = useState(false);
  const finished = queue.filter(item => item.done).length;

  async function run() {
    if (busy) return;
    setBusy(true);
    const next = [...queue];
    for (const [index, entry] of next.entries()) {
      if (entry.done) continue;
      const form = new FormData();
      form.set("image", entry.file);
      next[index] = { ...entry, status: "Saving…" };
      setQueue([...next]);
      try {
        if (entry.file.size > maxUploadBytes || !entry.file.size) {
          next[index] = { ...entry, status: "Invalid file size. Choose an image up to 12 MB." };
        } else {
          const result = await saveArtwork(form, true);
          next[index] = { ...entry, status: result.id ? "Draft saved" : result.error || "Please retry",
            id: result.id || result.duplicate, done: !!(result.id || result.duplicate) };
        }
      } catch {
        next[index] = { ...entry, status: "Interrupted. Retry to check for a saved copy." };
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
      <label>Choose images<input type="file" multiple disabled={busy} accept="image/jpeg,image/png,image/webp"
        onChange={e => setQueue(Array.from(e.target.files || [], file => ({ file, status: "Ready" })))}/></label>
      {queue.length > 0 && <>
        <progress max={queue.length} value={finished} aria-label="Batch progress"/>
        <p role="status">{finished} of {queue.length} processed</p>
        {finished < queue.length && <button className="primary" disabled={busy} onClick={run}>{busy ? "Importing…" : finished ? "Retry remaining images" : "Save as drafts"}</button>}
        <ul>{queue.map((item, i) => <li className="queue-line" key={i}>
          <span>{item.file.name}</span><span>{item.status}</span>
          {item.id && <Link href={"/admin/artworks/" + item.id} className="text-link">Review</Link>}
        </li>)}</ul>
      </>}
    </section>
  </>;
}
