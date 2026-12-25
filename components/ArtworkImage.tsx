"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { Expand, X } from "lucide-react";
import type { Painting } from "@/app/actions/gallery";

type Subject = Pick<Painting, "id" | "title" | "altText" | "updatedAt">;

export function PaintingImage({ art, full = false, eager = false }: { art: Subject; full?: boolean; eager?: boolean }) {
  const src = `/media/${encodeURIComponent(art.id)}?v=${art.updatedAt.getTime()}${full ? "" : "&thumb=1"}`;
  const [failed, setFailed] = useState("");
  const [attempt, setAttempt] = useState(0);
  if (failed === src) return <span className="image-failure" role="status">
    Image unavailable <button type="button" onClick={() => { setFailed(""); setAttempt(n => n + 1); }}>Retry</button>
  </span>;
  return <Image key={src + attempt} alt={art.altText || art.title} src={src} fill unoptimized
    loading={eager ? "eager" : "lazy"} className="object-contain" onError={() => setFailed(src)}/>;
}

function Viewer({ art, close }: { art: Subject; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const previous = document.body.style.overflow;
    const trigger = document.activeElement;
    document.body.style.overflow = "hidden";
    el.showModal();
    return () => {
      el.close();
      document.body.style.overflow = previous;
      if (trigger instanceof HTMLElement) trigger.focus({ preventScroll: true });
    };
  }, []);
  return <dialog ref={ref} className="viewer" aria-label={art.title}
    onCancel={close} onClick={event => { if (event.target === event.currentTarget) close(); }}>
    <button className="viewer-close" type="button" aria-label="Close image" onClick={close}><X/></button>
    <div className="viewer-art"><PaintingImage art={art} full eager/></div>
    <p>{art.title}</p>
  </dialog>;
}

export default function ArtworkImage({ art, full = false, eager = false }: { art: Subject; full?: boolean; eager?: boolean }) {
  const [open, setOpen] = useState(false);
  return <div className={full ? "art-frame detail-frame" : "art-frame"}>
    <PaintingImage art={art} full={full} eager={eager}/>
    <button type="button" className="expand-image" onClick={() => setOpen(true)} aria-label={"Enlarge " + art.title}>
      <span><Expand size={18}/></span>
    </button>
    {open && <Viewer art={art} close={() => setOpen(false)}/>}
  </div>;
}
