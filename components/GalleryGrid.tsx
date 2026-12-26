"use client";
import Link from "next/link";
import { ArrowDown, ArrowUpRight } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import type { Painting } from "@/app/actions/gallery";
import ArtworkImage from "./ArtworkImage";
import { galleryURL, type Selection } from "@/lib/studio/navigation";
import { remember } from "./GalleryReturn";
import { saleLabels } from "@/lib/studio/rules";
import { studio } from "@/lib/studio-content";

function ratio(art: Painting) {
  return art.imageWidth && art.imageHeight ? art.imageWidth / art.imageHeight : 0.75;
}

export default function GalleryGrid({ works, opening, selection, children }: {
  works: Painting[]; opening: boolean; selection: Selection; children: ReactNode;
}) {
  const exhibition = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // A cached Next route can retain its old fragment ahead of the current one.
    const anchor = location.hash.slice(location.hash.lastIndexOf("#"));
    const match = works.find(art => anchor === "#work-" + encodeURIComponent(art.id));
    if (!match && anchor !== "#collection") return;
    if (anchor !== location.hash) history.replaceState(null, "", anchor);
    if (!match && document.documentElement.hasAttribute("data-return")) return;
    const frame = requestAnimationFrame(() => {
      const painting = document.getElementById(match ? "work-" + match.id : "collection");
      if (!painting) return;
      const bounds = painting.getBoundingClientRect();
      if (match) {
        if (bounds.bottom < 80 || bounds.top >= innerHeight) painting.scrollIntoView({block:"center"});
      } else if (bounds.top > 110 || bounds.top < 0) painting.scrollIntoView();
    });
    return () => cancelAnimationFrame(frame);
  }, [works]);
  useEffect(() => {
    const root = exhibition.current!;
    if (!("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) {
        entry.target.classList.add("entered");
        observer.unobserve(entry.target);
      }
    });
    root.querySelectorAll(".paintings li").forEach(el => {
      if (el.getBoundingClientRect().top >= window.innerHeight) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [works]);

  function exhibit(art: Painting, index: number) {
    return <>
      <ArtworkImage art={art} works={works} index={index} eager={index === 0 || (!opening && index < 3)} selection={selection}/>
      <figcaption>
        <Link className="art-title" href={"/artwork/" + encodeURIComponent(art.id)} prefetch={false}
          onNavigate={() => remember(galleryURL(selection.category, selection.page, selection.query, "work-" + art.id))}>
          {art.title}<ArrowUpRight size={17} aria-hidden/>
        </Link>
        <span className={"sale status-" + art.saleStatus}>{saleLabels[art.saleStatus]}</span>
      </figcaption>
      {(art.medium || art.year) && <p className="metadata">{[art.medium, art.year].filter(Boolean).join(" · ")}</p>}
    </>;
  }
  const rest = works.slice(opening ? 1 : 0);
  const first = works[0];
  return <div ref={exhibition}>
    {opening && <section className="overture" aria-labelledby="artist">
      <div className="wrap spread">
        <div className="credit">
          <p className="imprint">Original paintings <span/> Vadodara, India</p>
          <h1 id="artist" aria-label={studio.artistName}>Kavita Brijesh <em>Rajput</em></h1>
          <blockquote>“For me, painting is a language without boundaries.”</blockquote>
          <a className="primary explore" href="#collection">Explore the collection <ArrowDown size={18}/></a>
        </div>
        <figure className="frontispiece" id={"work-" + first.id} style={{ "--ratio": ratio(first) } as React.CSSProperties}>
          {exhibit(first, 0)}
        </figure>
      </div>
    </section>}
    <section className="wrap catalogue" id="collection" tabIndex={-1} aria-labelledby="collection-title">
      {children}
      {rest.length > 0 && <ul className={"paintings" + (rest.length <= 2 ? " pair" : "")}>
        {rest.map((art, i) => <li key={art.id} id={"work-" + art.id}>
          <figure style={{ "--ratio": ratio(art) } as React.CSSProperties}>{exhibit(art, i + Number(opening))}</figure>
        </li>)}
      </ul>}
      {!rest.length && opening && <a className="text-link" href={"#work-" + first.id}>View {first.title} ↑</a>}
    </section>
  </div>;
}
