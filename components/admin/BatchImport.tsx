"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { saveArtwork } from "@/app/admin/(dashboard)/artworks/actions";
import { uploadLimitLabel, uploadSizeError } from "@/lib/studio/rules";
import SaveRecovery from "./SaveRecovery";
import { useUnsavedWork } from "./useUnsavedWork";
import { useHydrated } from "@/components/useHydrated";
import { useInterruptedWork, type QueueEntry as Entry } from "./InterruptedWork";

export default function BatchImport() {
  const hydrated = useHydrated();
  const path = "/admin/artworks/batch";
  const { restored, register, discard } = useInterruptedWork(path);
  const [queue, setQueue] = useState<Entry[]>(() => restored?.kind === "batch"
    ? restored.data.queue.map(entry => entry.saving
      ? { ...entry, saving: false, outcome: "failed", status: "Save unconfirmed. Check for an existing copy before retrying." }
      : entry)
    : []);
  const [busy, setBusy] = useState(false);
  const stop = useRef(false);
  const [stopping, setStopping] = useState(false);
  const [recover, setRecover] = useState(!!restored?.needsReview);
  const count = (value: Entry["outcome"]) => queue.filter(item => item.outcome === value).length;
  const finished = count("saved") + count("skipped");

  const stopAfterPhoto = useCallback(() => { stop.current = true; }, []);
  const leave = useCallback(() => { discard(); stopAfterPhoto(); }, [discard, stopAfterPhoto]);
  useLayoutEffect(() => {
    register(finished < queue.length ? () => ({
      path, kind: "batch", needsReview: busy || (recover && queue.some(item => item.outcome === "failed")), data: { queue },
    }) : null);
  }, [register, finished, queue, busy, recover]);
  useUnsavedWork(finished < queue.length, busy
    ? "Leave while saving? The current photo may still save. Remaining photos will be removed from the queue. Saved drafts stay in the studio."
    : "Leave and discard unfinished photos? Saved drafts stay in the studio.", leave);
  useEffect(() => stopAfterPhoto, [stopAfterPhoto]);

  async function run() {
    if (busy) return;
    stop.current = false;
    setStopping(false);
    setRecover(false);
    setBusy(true);
    const next = [...queue];
    for (const [index, entry] of next.entries()) {
      if (stop.current) break;
      if (entry.outcome === "saved" || entry.outcome === "skipped") continue;
      next[index] = { ...entry, outcome: "pending", saving: true, status: "Saving…" };
      setQueue([...next]);
      try {
        const sizeIssue = uploadSizeError(entry.file.size);
        if (sizeIssue) {
          next[index] = { ...entry, outcome: "failed", status: sizeIssue };
        } else {
          const form = new FormData();
          form.set("image", entry.file);
          const result = await saveArtwork(form, true);
          if (result.recover) {
            stop.current = true;
            setRecover(true);
          }
          next[index] = { ...entry, status: result.id ? "Draft saved" : result.error || "Please retry",
            id: result.id || result.duplicate, outcome: result.id ? "saved" : result.duplicate ? "skipped" : "failed" };
        }
      } catch {
        stop.current = true;
        setRecover(true);
        next[index] = { ...entry, outcome: "failed", status: "Save unconfirmed. Check for an existing copy before retrying." };
      }
      setQueue([...next]);
    }
    setBusy(false);
    setStopping(false);
  }
  return <>
    <Link className="text-link" href="/admin/artworks">← Back to paintings</Link>
    <div className="workspace-title"><h1>Add several paintings</h1></div>
    {restored && finished < queue.length && <p className="studio-notice" role="status">Unfinished queue restored in this tab. Check the photo list before continuing.</p>}
    <section className="paper fields">
      <p>Choose photos up to {uploadLimitLabel} each to save as private drafts. Exact duplicates are skipped. Keep this tab open until saving finishes. Save before going back. Refreshing or leaving the studio can discard unsaved photos.</p>
      <label>Choose painting photos<input type="file" multiple disabled={!hydrated || busy} accept="image/jpeg,image/png,image/webp"
        onChange={e => {
          const added = Array.from(e.target.files || [], (file): Entry => ({ file, status: "Ready", outcome: "pending" }));
          setQueue(previous => [...previous, ...added]);
          e.target.value = "";
        }}/></label>
      {queue.length > 0 && <>
        <progress max={queue.length} value={queue.length - count("pending")} aria-label="Batch progress"/>
        <p role="status">{count("saved")} {count("saved") === 1 ? "draft" : "drafts"} saved · {count("skipped")} already in studio · {count("pending")} waiting · {count("failed")} {count("failed") === 1 ? "needs" : "need"} attention</p>
        {finished < queue.length && <button className="primary" disabled={busy} onClick={run}>{busy ? "Importing…" : count("failed") ? "Retry remaining images" : "Save as drafts"}</button>}
        {busy && <button type="button" className="muted-btn" disabled={stopping} onClick={() => {
          stop.current = true;
          setStopping(true);
        }}>{stopping ? "Stopping after this photo…" : "Stop after this photo"}</button>}
        {!busy && recover && count("failed") > 0 && <>
          <p className="issue" role="alert">Import paused. Check your connection and sign-in. Retry checks for existing copies and skips confirmed drafts.</p>
          <SaveRecovery/>
        </>}
        {finished === queue.length && <div className="studio-notice" role="status"><p>Finished. New paintings are saved privately until you publish them.</p><Link href="/admin/artworks?state=DRAFT" className="text-link">Review private drafts</Link></div>}
        <ul>{queue.map((item, i) => <li className="queue-line" key={i}>
          <span>{item.file.name}</span><span>{item.status}</span>
          {(item.outcome === "failed" || item.outcome === "pending") && <button type="button" className="muted-btn" aria-label={"Remove photo " + item.file.name} disabled={busy}
            onClick={() => setQueue(queue.filter((_, index) => index !== i))}>Remove photo</button>}
          {item.id && <Link href={"/admin/artworks/" + item.id} className="text-link">{item.outcome === "skipped" ? "Open existing" : "Open draft"}</Link>}
        </li>)}</ul>
      </>}
    </section>
  </>;
}
