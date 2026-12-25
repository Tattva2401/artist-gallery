"use client";

import { useRouter } from "next/navigation";
import { useState, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import type { Artwork, SaleStatus, Publication } from "@prisma/client";
import { saveArtwork } from "@/app/admin/(dashboard)/artworks/actions";
import { saleLabels, visibilityLabels, maxUploadBytes } from "@/lib/studio/rules";
import { PaintingImage } from "@/components/ArtworkImage";

export default function ArtworkForm({ art }: { art?: Omit<Artwork, "imageUrl" | "imageHash"> }) {
  const router = useRouter();
  const [title, setTitle] = useState(art?.title ?? "");
  const [sale, setSale] = useState<SaleStatus>(art?.saleStatus ?? "DISPLAY");
  const [visibility, setVisibility] = useState<Publication>(art?.publication ?? "DRAFT");
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    if (visibility === "ARCHIVED" && art?.publication !== visibility && !confirm("Archive this painting and remove it from public view?")) return;
    setBusy(true);
    setError("");
    try {
      const result = await saveArtwork(data);
      if (result.id) {
        router.push("/admin/artworks?saved=" + result.id);
        return;
      }
      setError(result.error || "Please retry.");
    } catch {
      setError("Upload interrupted. Check the catalogue and your session before retrying.");
    }
    setBusy(false);
  }
  return <>
    <Link href="/admin/artworks" className="text-link">← Catalogue</Link>
    <div className="workspace-title">
      <h1>{art ? "Edit painting" : "Add a painting"}</h1>
      {!art && <Link href="/admin/artworks/batch" className="text-link">Import several paintings</Link>}
    </div>
    <form onSubmit={submit} className="editor">
      {art && <><input type="hidden" name="id" value={art.id}/><input type="hidden" name="version" value={art.updatedAt.toISOString()}/></>}
      <div className="preview paper">
        <div className="art-frame">
          {preview ? <Image fill unoptimized src={preview} alt="Selected painting preview" className="object-contain"/> :
            art ? <PaintingImage art={art}/> : <span>Image preview</span>}
        </div>
        <div className="caption-row"><h2>{title || "Untitled"}</h2><span className={"sale status-" + sale}>{saleLabels[sale]}</span></div>
        <label>{art ? "Replace image (optional)" : "Painting image"}
          <input name="image" disabled={busy} type="file" required={!art} accept="image/jpeg,image/png,image/webp" onChange={event => {
            const file = event.target.files?.[0];
            setError("");
            if (file && (file.size > maxUploadBytes || !file.size)) {
              event.target.value = "";
              setError("Choose a non-empty image up to 12 MB.");
              setPreview("");
            } else setPreview(file ? URL.createObjectURL(file) : "");
          }}/>
        </label>
        <p className="metadata">JPEG, PNG or WebP · maximum 12 MB</p>
      </div>
      <fieldset disabled={busy} className="fields paper">
        <label>Title<input name="title" value={title} maxLength={140} required onChange={e => setTitle(e.target.value)}/></label>
        <div className="field-pair">
          <label>Category<input name="category" maxLength={60} defaultValue={art?.category ?? ""} placeholder="Portraits" list="categories"/></label>
          <datalist id="categories">{["Portraits", "Nature", "Figurative", "Devotional"].map(name => <option key={name}>{name}</option>)}</datalist>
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
        <p className="metadata">{visibility === "PUBLISHED" ? "This painting will appear in the public gallery." : "Only studio administrators can view this painting."}</p>
        {error && <p role="alert" className="issue">{error}</p>}
        {busy && <progress aria-label="Saving painting"/>}
        <button className="primary">{busy ? "Saving…" : visibility === "DRAFT" ? "Save draft" : visibility === "ARCHIVED" ? "Save in archive" : art?.publication === "PUBLISHED" ? "Save changes" : "Publish painting"}</button>
      </fieldset>
    </form>
  </>;
}
