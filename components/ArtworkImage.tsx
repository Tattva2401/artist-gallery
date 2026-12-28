"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type RefObject } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, Expand, X, ZoomIn, ZoomOut } from "lucide-react";
import type { Painting } from "@/app/actions/gallery";
import { galleryPageSize, galleryURL, type Selection } from "@/lib/studio/navigation";
import { viewerPage } from "@/app/actions/viewer";
import { remember } from "./GalleryReturn";
import { useHydrated } from "./useHydrated";

type Subject = Pick<Painting, "id" | "title" | "altText" | "updatedAt">;
type ImageProps = { art: Subject; full?: boolean; eager?: boolean; priority?: boolean };

export function PaintingImage({ art, full = false, eager = false, priority = eager, retryFocus }:
  ImageProps & { retryFocus?: RefObject<HTMLButtonElement | null> }) {
  const src = `/media/${encodeURIComponent(art.id)}?v=${art.updatedAt.getTime()}${full ? "" : "&thumb=1"}`;
  const [failed, setFailed] = useState("");
  const [attempt, setAttempt] = useState(0);
  if (failed === src) return <span className="image-failure" role="status">
    Image unavailable <button type="button" onClick={() => {
      // The retry button unmounts immediately, even when the next request fails.
      retryFocus?.current?.focus({ preventScroll: true });
      setFailed("");
      setAttempt(n => n + 1);
    }}>Retry</button>
  </span>;
  return <Image key={src + attempt} alt={art.altText || art.title} src={src} fill unoptimized
    fetchPriority={priority ? "high" : eager ? "auto" : "low"} loading={eager ? "eager" : "lazy"}
    className="object-contain" onError={() => setFailed(src)}/>;
}

function Viewer({ works: initialWorks, start, selection, close }: {
  works: Subject[]; start: number; selection?: Selection; close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [index, setIndex] = useState(start);
  const [works, setWorks] = useState(initialWorks);
  const [page, setPage] = useState(selection?.page ?? 1);
  const [loading, setLoading] = useState(false);
  const [issue, setIssue] = useState("");
  const total = selection?.total ?? works.length;
  const position = (page - 1) * galleryPageSize + index + 1;
  const [zoom, setZoom] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const scroll = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!zoom || !scroll.current) return;
    const box = scroll.current;
    const center = () => box.scrollTo((box.scrollWidth - box.clientWidth) / 2, (box.scrollHeight - box.clientHeight) / 2);
    center();
    if (!("ResizeObserver" in window)) return;
    const resize = new ResizeObserver(center);
    resize.observe(box);
    return () => resize.disconnect();
  }, [zoom]);
  const art = works[index];
  const multiple = total > 1;
  useEffect(() => {
    const el = ref.current!;
    const previous = document.body.style.overflow;
    const trigger = document.activeElement;
    document.body.style.overflow = "hidden";
    el.showModal();
    return () => {
      el.close();
      document.body.style.overflow = previous;
      if (trigger instanceof HTMLElement && trigger.isConnected) {
        trigger.focus({ preventScroll: true });
        // Changing columns during a rotation can move the opener outside the viewport.
        const bounds = trigger.getBoundingClientRect();
        // Short landscape layouts let the masthead scroll off the top.
        const header = Math.max(0, document.querySelector(".masthead")?.getBoundingClientRect().bottom ?? 0);
        if (bounds.bottom <= header || bounds.top >= window.innerHeight) {
          trigger.scrollIntoView({ block: "center", behavior: "instant" });
        }
      }
    };
  }, []);
  useEffect(() => {
    // A browser can drop keyboard focus when the arrow just used becomes disabled.
    const dialog = ref.current;
    if (!dialog?.open) return;
    const focused = document.activeElement;
    if (!dialog.contains(focused) || focused?.matches(":disabled")) {
      const target = dialog.querySelector<HTMLButtonElement>(".viewer-controls button:enabled");
      (target ?? dialog.querySelector<HTMLButtonElement>(".viewer-close"))?.focus({ preventScroll: true });
    }
  }, [position]);
  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(close, 200);
    return () => window.clearTimeout(timer);
  }, [leaving, close]);

  function dismiss() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) close();
    else setLeaving(true);
  }
  async function move(delta: number) {
    if (leaving || loading || position + delta < 1 || position + delta > total) return;
    setIssue("");
    if (works[index + delta]) {
      setZoom(false);
      setIndex(index + delta);
      return;
    }
    if (!selection) return;
    setLoading(true);
    try {
      const next = await viewerPage(selection.query, selection.category, page + delta);
      if (!next || next.total !== total) {
        setIssue("The collection changed. Close the viewer and refresh the gallery.");
        return;
      }
      setZoom(false);
      setWorks(next.works);
      setPage(page + delta);
      setIndex(delta > 0 ? 0 : next.works.length - 1);
    } catch {
      setIssue("Couldn’t load the next group. Try that arrow again.");
    } finally {
      setLoading(false);
    }
  }
  return <dialog ref={ref} className={"viewer" + (leaving ? " leaving" : "")} aria-label={art.title}
    onCancel={event => { event.preventDefault(); dismiss(); }}
    onKeyDown={event => {
      if (event.key === "Tab" && !event.altKey && !event.ctrlKey && !event.metaKey) {
        const controls = event.currentTarget.querySelectorAll<HTMLElement>('button:enabled, a[href], [tabindex="0"]');
        const first = controls[0], last = controls[controls.length - 1];
        if (event.target === (event.shiftKey ? first : last)) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus({ preventScroll: true });
        }
        return;
      }
      if (zoom || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
      event.preventDefault();
      move(event.key === "ArrowRight" ? 1 : -1);
    }} onClick={event => { if (event.target === event.currentTarget) dismiss(); }}>
    <button ref={closeButton} className="viewer-close" type="button" aria-label="Close image" onClick={dismiss}><X/></button>
    <button className="viewer-zoom" type="button" aria-label={zoom ? "Fit painting" : "Zoom in"} onClick={() => setZoom(!zoom)}>
      {zoom ? <ZoomOut/> : <ZoomIn/>}
    </button>
    <div ref={scroll} className="viewer-scroll" key={art.id} tabIndex={zoom ? 0 : -1}>
      <div className={"viewer-art" + (zoom ? " zoomed" : "")}><PaintingImage art={art} full eager retryFocus={closeButton}/></div>
    </div>
    <div className="viewer-controls">
      {multiple && <button aria-label="Previous painting" disabled={position === 1} aria-disabled={loading || position === 1} onClick={() => move(-1)}><ArrowLeft/></button>}
      <div aria-live="polite" aria-atomic="true">
        <p>{issue || (loading ? "Loading paintings…" : art.title)}</p>
        {multiple && <span>{position} of {total}</span>}
        {selection && <Link href={"/artwork/" + encodeURIComponent(art.id)} prefetch={false}
          onNavigate={() => {
            const target = galleryURL(selection.category, page, selection.query, "work-" + art.id);
            const opener = galleryURL(selection.category, selection.page, selection.query, "work-" + initialWorks[start].id);
            remember(target, page === selection.page ? target : opener);
            close();
          }}>View details <ArrowUpRight size={15}/></Link>}
      </div>
      {multiple && <button aria-label="Next painting" disabled={position === total} aria-disabled={loading || position === total} onClick={() => move(1)}><ArrowRight/></button>}
    </div>
  </dialog>;
}

export default function ArtworkImage({ art, full = false, eager = false, works, index = 0, selection }: ImageProps & {
  works?: Subject[]; index?: number; selection?: Selection;
}) {
  const hydrated = useHydrated();
  const opener = useRef<HTMLButtonElement>(null);
  // Native lazy loading can fetch several screens of art on slow connections.
  // Keep the opening painting eager and request other frames as they approach.
  const [near, setNear] = useState(false);
  useEffect(() => {
    const target = opener.current;
    if (eager || near || !target) return;
    if (!("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        setNear(true);
        observer.disconnect();
      }
    }, { rootMargin: "120px 0px" });
    observer.observe(target);
    return () => observer.disconnect();
  }, [eager, near]);
  const show = eager || near || (hydrated && !("IntersectionObserver" in window));
  const painting = <PaintingImage art={art} full={full} eager={eager} priority={eager && index === 0} retryFocus={opener}/>;
  const [open, setOpen] = useState(false);
  return <div className={full ? "art-frame detail-frame" : "art-frame"}>
    {show ? painting : <noscript>{painting}</noscript>}
    <button ref={opener} type="button" className="expand-image" onFocus={() => setNear(true)} disabled={!hydrated} onClick={e => { e.currentTarget.focus({preventScroll:true}); setOpen(true); }}
      aria-label={"Enlarge " + art.title} aria-haspopup="dialog">
      <span><Expand size={17}/></span>
    </button>
    {open && <Viewer works={works ?? [art]} start={index} selection={selection} close={() => setOpen(false)}/>}
  </div>;
}
