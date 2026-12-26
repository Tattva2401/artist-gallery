"use client";

import { useRouter } from "next/navigation";
import { useState, useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import type { Artwork, SaleStatus, Publication } from "@prisma/client";
import { saveArtwork } from "@/app/admin/(dashboard)/artworks/actions";
import { saleLabels, visibilityLabels, maxUploadBytes, setSelectedImage } from "@/lib/studio/rules";
import { PaintingImage } from "@/components/ArtworkImage";
import { useHydrated } from "@/components/useHydrated";

export default function ArtworkForm({ art, categories, query }: { categories: string[]; query: string; art?: Omit<Artwork, "imageUrl" | "imageHash"> }) {
  const router = useRouter();
  const hydrated = useHydrated();
  const input = useRef<HTMLInputElement>(null);
  const issue = useRef<HTMLParagraphElement>(null);
  const [dirty, setDirty] = useState(false);
  const [fileError, setFileError] = useState("");
  const [duplicate, setDuplicate] = useState("");
  const catalogue = "/admin/artworks" + query;
  useEffect(() => {
    if (!dirty) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    function guard(event: MouseEvent) {
      const link = event.target instanceof Element && event.target.closest("a[href]");
      if (!link || event.metaKey || event.ctrlKey || event.shiftKey || link.getAttribute("target") === "_blank") return;
      if (!window.confirm("Leave this editor and discard unsaved changes?")) {
        event.preventDefault();
        event.stopPropagation();
      }
    }
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", guard, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", guard, true);
    };
  }, [dirty]);
  const [title, setTitle] = useState(art?.title ?? "");
  const [sale, setSale] = useState<SaleStatus>(art?.saleStatus ?? "DISPLAY");
  const [visibility, setVisibility] = useState<Publication>(art?.publication ?? "DRAFT");
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || fileError) return;
    const data = new FormData(event.currentTarget);
    setSelectedImage(data, input.current?.files?.[0]);
    if (visibility === "ARCHIVED" && art?.publication !== visibility && !confirm("Archive this painting and remove it from public view?")) return;
    setBusy(true);
    setDuplicate("");
    setError("");
    try {
      const result = await saveArtwork(data);
      if (result.id) {
        setDirty(false);
        router.replace(catalogue + (query ? "&" : "?") + "saved=" + encodeURIComponent(result.id));
        return;
      }
      setDuplicate(result.duplicate || "");
      setError(result.error || "Please retry.");
    } catch {
      setError("Upload interrupted. Check the catalogue and your session before retrying.");
    }
    setBusy(false);
    requestAnimationFrame(() => issue.current?.focus());
  }
  return <>
    <Link href={catalogue} className="text-link">← Catalogue</Link>
    <div className="workspace-title">
      <h1>{art ? "Edit painting" : "Add a painting"}</h1>
      {!art && <Link href="/admin/artworks/batch" className="text-link">Import several paintings</Link>}
    </div>
    <form method="post" onSubmit={submit} onChange={() => setDirty(true)} className="editor" aria-busy={!hydrated || busy}>
      {art && <><input type="hidden" name="id" value={art.id}/><input type="hidden" name="version" value={art.updatedAt.toISOString()}/></>}
      <div className="preview paper">
        <div className="art-frame">
          {preview ? <Image fill unoptimized src={preview} onError={() => setFileError("Cannot read this file. Choose another image.")} alt="Selected painting preview" className="object-contain"/> :
            art ? <PaintingImage art={art} eager/> : <span>Image preview</span>}
        </div>
        <div className="caption-row"><h2>{title || "Untitled"}</h2><span className={"sale status-" + sale}>{saleLabels[sale]}</span></div>
        <label>{art ? "Replace image (optional)" : "Painting image"}
          <input ref={input} name="image" disabled={!hydrated || busy} type="file" required={!art} accept="image/jpeg,image/png,image/webp" onChange={event => {
            const file = event.target.files?.[0];
            setError("");
            setFileError("");
            setDuplicate("");
            if (file && (file.size > maxUploadBytes || !file.size)) {
              event.target.value = "";
              setFileError("Choose a non-empty image up to 12 MB.");
              setPreview("");
            } else setPreview(file ? URL.createObjectURL(file) : "");
          }}/>
        </label>
        <p className="metadata">JPEG, PNG or WebP · up to 12 MB and 40 megapixels</p>
        {fileError && <p className="issue" role="alert">{fileError}</p>}
        {(preview || fileError) && <button type="button" disabled={busy} className="text-link" onClick={() => {
          if (input.current) input.current.value = "";
          setFileError(""); setPreview(""); setError(""); setDuplicate("");
        }}>{art ? "Keep saved image" : "Clear selection"}</button>}
      </div>
      <fieldset disabled={!hydrated || busy} className="fields paper">
        <label>Title<input name="title" value={title} maxLength={140} required onChange={e => setTitle(e.target.value)}/></label>
        <div className="field-pair">
          <label>Category<input name="category" maxLength={60} defaultValue={art?.category ?? ""} placeholder="Portraits" list="categories"/></label>
          <datalist id="categories">{categories.map(name => <option key={name}>{name}</option>)}</datalist>
          <label>Medium<input name="medium" maxLength={100} defaultValue={art?.medium ?? ""} placeholder="Acrylic on canvas"/></label>
          <label>Dimensions with units<input name="dimensions" maxLength={80} defaultValue={art?.dimensions ?? ""} placeholder="24 × 36 inches"/></label>
          <label>Year<input type="number" min={1000} max={new Date().getFullYear()} name="year" defaultValue={art?.year ?? ""}/></label>
        </div>
        <label>Story<textarea rows={4} name="description" maxLength={4000} defaultValue={art?.description}/></label>
        <label>Image description for screen readers<textarea rows={2} name="altText" maxLength={300} defaultValue={art?.altText ?? ""}/></label>
        <div className="field-pair">
          <label>Availability<select name="saleStatus" value={sale} onChange={e => setSale(e.target.value as SaleStatus)}>
            {Object.entries(saleLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
          </select></label>
          <label>Visibility<select name="publication" value={visibility} onChange={e => setVisibility(e.target.value as Publication)}>
            {Object.entries(visibilityLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
          </select></label>
        </div>
        <p className="metadata">Availability is the label under the painting. Only visibility controls who can see it.</p>
        <p className="metadata">{visibility === "PUBLISHED" ? "This painting will appear in the public gallery." : "Only studio administrators can view this painting."}</p>
        {dirty && <p role="status" className="metadata">{busy ? "Saving your changes…" : "Unsaved changes"}</p>}
        {error && <p ref={issue} tabIndex={-1} role="alert" className="issue">{error}</p>}
        {duplicate && <Link href={"/admin/artworks/" + duplicate} className="text-link">Review existing painting</Link>}
        {busy && <progress aria-label="Saving painting"/>}
        <button className="primary" disabled={busy || !!fileError}>{busy ? "Saving…" : visibility === "DRAFT" ? "Save draft" : visibility === "ARCHIVED" ? "Save in archive" : art?.publication === "PUBLISHED" ? "Save changes" : "Publish painting"}</button>
      </fieldset>
    </form>
  </>;
}
