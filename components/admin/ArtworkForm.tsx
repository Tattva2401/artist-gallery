"use client";

import { useRouter } from "next/navigation";
import { useState, useEffect, useLayoutEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import type { Artwork, SaleStatus, Publication } from "@prisma/client";
import { saveArtwork } from "@/app/admin/(dashboard)/artworks/actions";
import { hasKey, visibilityLabels, saleLabels, uploadLimitLabel, uploadSizeError, setSelectedImage } from "@/lib/studio/rules";
import { PaintingImage } from "@/components/ArtworkImage";
import { useUnsavedWork } from "./useUnsavedWork";
import { useInterruptedWork } from "./InterruptedWork";
import OfferEditor from "./OfferEditor";
import SaveRecovery from "./SaveRecovery";
import { useHydrated } from "@/components/useHydrated";

export default function ArtworkForm({ art, categories, query }: { categories: string[]; query: string; art?: Omit<Artwork, "imageUrl" | "imageHash"> }) {
  const router = useRouter();
  const hydrated = useHydrated();
  const path = "/admin/artworks/" + (art?.id ?? "new") + query;
  const { restored, register, discard } = useInterruptedWork(path);
  const saved = restored?.kind === "editor" ? restored.data : undefined;
  const value = (name: string) => {
    const entry = saved?.fields.get(name);
    return typeof entry === "string" ? entry : undefined;
  };
  const version = value("version") ?? art?.updatedAt.toISOString();
  const form = useRef<HTMLFormElement>(null);
  const submitted = useRef<FormData | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const [retained, setRetained] = useState(() => {
    const image = saved?.fields.get("image");
    return image instanceof File && image.size ? image : undefined;
  });
  const issue = useRef<HTMLParagraphElement>(null);
  const [dirty, setDirty] = useState(!!saved);
  const [fileError, setFileError] = useState(saved?.fileError ?? "");
  const [duplicate, setDuplicate] = useState("");
  const catalogue = "/admin/artworks" + query;
  const [title, setTitle] = useState(value("title") ?? art?.title ?? "");
  const oldSale = value("saleStatus");
  const oldVisibility = value("publication");
  const [sale, setSale] = useState<SaleStatus>(hasKey(saleLabels, oldSale) ? oldSale : art?.saleStatus ?? "DISPLAY");
  const [visibility, setVisibility] = useState<Publication>(hasKey(visibilityLabels, oldVisibility) ? oldVisibility : art?.publication ?? "DRAFT");
  const [preview, setPreview] = useState(() => retained ? URL.createObjectURL(retained) : "");
  const [error, setError] = useState(restored?.needsReview ? "Save unconfirmed. Check Paintings before retrying." : "");
  const [busy, setBusy] = useState(false);
  const [recover, setRecover] = useState(!!restored?.needsReview);

  useLayoutEffect(() => {
    const editor = form.current;
    register(dirty && editor ? () => {
      // During a save the fieldset is disabled and absent from a fresh FormData.
      const fields = busy && submitted.current ? submitted.current : new FormData(editor);
      setSelectedImage(fields, input.current?.files?.[0] ?? retained);
      return { kind: "editor", path, needsReview: busy || recover, data: { fields, fileError,
        detailsOpen: !!editor.querySelector("details")?.open } };
    } : null);
  }, [register, dirty, path, busy, recover, fileError, retained]);
  useUnsavedWork(dirty, busy
    ? "A save is in progress. If you leave, check the catalogue for the result. Leave now?"
    : "Leave this editor and discard unsaved changes?", discard);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  useEffect(() => {
    if (!busy && error) issue.current?.focus();
  }, [busy, error]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || fileError) return;
    const data = new FormData(event.currentTarget);
    setSelectedImage(data, input.current?.files?.[0] ?? retained);
    if (visibility === "ARCHIVED" && art?.publication !== visibility && !confirm("Archive this painting and remove it from public view?")) return;
    submitted.current = data;
    setBusy(true);
    setRecover(false);
    setDuplicate("");
    setError("");
    try {
      const result = await saveArtwork(data);
      if (result.id) {
        discard();
        setDirty(false);
        router.replace(catalogue + (query ? "&" : "?") + "saved=" + encodeURIComponent(result.id));
        return;
      }
      setRecover(!!result.recover);
      setDuplicate(result.duplicate || "");
      setError(result.error || "Please retry.");
    } catch {
      setRecover(true);
      setError("We couldn’t confirm the save. Check your sign-in and connection.");
    }
    setBusy(false);
  }
  return <>
    <Link href={catalogue} className="text-link">← Back to paintings</Link>
    <div className="workspace-title">
      <div><h1>{art ? "Edit painting" : "Add a painting"}</h1><p className="metadata">{art ? "Change details or the image, then save." : "You only need a photo and a title to get started."}</p></div>
      {!art && <Link href="/admin/artworks/batch" className="text-link">Add several paintings instead</Link>}
    </div>
    {saved && dirty && <p className="studio-notice" role="status">Unsaved changes restored in this tab. Check your painting before saving.</p>}
    <form ref={form} method="post" onSubmit={submit} onChange={() => setDirty(true)} className="editor" aria-busy={!hydrated || busy}
      onInvalidCapture={event => {
        if (event.target instanceof HTMLElement) {
          const details = event.target.closest("details");
          if (details) details.open = true;
        }
      }}>
      {art && <><input type="hidden" name="id" value={art.id}/><input type="hidden" name="version" value={version}/></>}
      <div className="preview paper">
        <h2>{art ? "Painting photo" : "Choose a photo"}</h2>
        <label>{art ? "Choose a replacement (optional)" : "Choose a painting image (required)"}
          <input ref={input} name="image" disabled={!hydrated || busy} type="file" required={!art && !retained} accept="image/jpeg,image/png,image/webp" onChange={event => {
            const file = event.target.files?.[0];
            setRetained(undefined);
            setError("");
            setFileError("");
            setDuplicate("");
            const sizeIssue = file && uploadSizeError(file.size);
            if (sizeIssue) {
              event.target.value = "";
              setFileError(sizeIssue);
              setPreview("");
            } else setPreview(file ? URL.createObjectURL(file) : "");
          }}/>
        </label>
        {retained && <p className="metadata">Restored photo · {retained.name}</p>}
        <p className="metadata">Use a JPG, PNG or WebP image, up to {uploadLimitLabel}.</p>
        <div className="art-frame">
          {preview ? <Image fill unoptimized src={preview} onError={() => setFileError("Cannot read this file. Choose another image.")} alt="Selected painting preview" className="object-contain"/> :
            art ? <PaintingImage art={art} eager/> : <span>Preview appears here after choosing a photo</span>}
        </div>
        <div className="caption-row"><h2>{title || "Untitled"}</h2><span className={"sale status-" + sale}>{saleLabels[sale]}</span></div>

        {fileError && <p className="issue" role="alert">{fileError}</p>}
        {(preview || fileError) && <button type="button" disabled={busy} className="text-link" onClick={() => {
          if (input.current) input.current.value = "";
          setRetained(undefined);
          setFileError(""); setPreview(""); setError(""); setDuplicate("");
        }}>{art ? "Keep saved image" : "Clear selection"}</button>}
      </div>
      <fieldset disabled={!hydrated || busy} className="fields paper">
        <h2>Painting details</h2>
        <label>Title (required)<input name="title" value={title} maxLength={140} required placeholder="Name of the painting" onChange={e => setTitle(e.target.value)}/></label>
        <label>Sale status<select name="saleStatus" value={sale} onChange={e => setSale(e.target.value as SaleStatus)}>
          {Object.entries(saleLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
        </select><span className="metadata">Sold paintings can still be displayed in the gallery.</span></label>
        <details className="studio-details" open={saved?.detailsOpen ?? !!art}>
          <summary>More details (optional)</summary>
          <div className="fields">
        <div className="field-pair">
          <label>Category<input name="category" maxLength={60} defaultValue={value("category") ?? art?.category ?? ""} placeholder="Portraits" list="categories"/></label>
          <datalist id="categories">{categories.map(name => <option key={name}>{name}</option>)}</datalist>
          <label>Medium<input name="medium" maxLength={100} defaultValue={value("medium") ?? art?.medium ?? ""} placeholder="Acrylic on canvas"/></label>
          <label>Dimensions with units<input name="dimensions" maxLength={80} defaultValue={value("dimensions") ?? art?.dimensions ?? ""} placeholder="24 × 36 inches"/></label>
          <label>Year<input type="number" min={1000} max={new Date().getFullYear()} name="year" defaultValue={value("year") ?? art?.year ?? ""}/></label>
        </div>
        <label>About this painting<textarea rows={4} name="description" maxLength={4000} defaultValue={value("description") ?? art?.description}/></label>
        <label>Short visual description<textarea placeholder="Describe what is shown in the painting" rows={2} name="altText" maxLength={300} defaultValue={value("altText") ?? art?.altText ?? ""}/></label>
          </div>
        </details>
        <OfferEditor initial={art?.offers} restored={value("offers")} sale={sale} dirty={()=>setDirty(true)}/>
        <fieldset className="visibility-choices">
          <legend>Who can see this painting?</legend>
          <label className="visibility-choice"><input name="publication" type="radio" value="DRAFT" checked={visibility === "DRAFT"} onChange={() => setVisibility("DRAFT")}/>
            <span><strong>Private draft</strong><small>Only visible in the studio. Publish it later.</small></span>
          </label>
          <label className="visibility-choice"><input name="publication" type="radio" value="PUBLISHED" checked={visibility === "PUBLISHED"} onChange={() => setVisibility("PUBLISHED")}/>
            <span><strong>Show in the public gallery</strong><small>Anyone visiting your website can see it.</small></span>
          </label>
          {art && <label className="visibility-choice"><input name="publication" type="radio" value="ARCHIVED" checked={visibility === "ARCHIVED"} onChange={() => setVisibility("ARCHIVED")}/>
            <span><strong>Move to archive</strong><small>Hide this painting and keep it for future use.</small></span>
          </label>}
        </fieldset>
        {dirty && <p role="status" className="metadata">{busy ? "Saving your changes…" : "Unsaved changes. Save before going back or refreshing."}</p>}
        {error && <p ref={issue} tabIndex={-1} role="alert" className="issue">{error}</p>}
        {error && recover && <SaveRecovery/>}
        {duplicate && <Link href={"/admin/artworks/" + duplicate} className="text-link">Review existing painting</Link>}
        {busy && <progress aria-label="Saving painting"/>}
        <div className="editor-actions">
          <button className="primary" disabled={busy || !!fileError}>{busy ? "Saving…" : visibility === "DRAFT" ? "Save private draft" : visibility === "ARCHIVED" ? "Save in archive" : art?.publication === "PUBLISHED" ? "Save changes" : "Publish painting"}</button>
          <Link href={catalogue} className="text-link">Cancel</Link>
        </div>
      </fieldset>
    </form>
  </>;
}
