"use client";
import { ArrowUpRight, Menu, X } from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { studio } from "@/lib/studio-content";
import { useGalleryReturn } from "./GalleryReturn";

export default function Navbar() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const back = () => { document.documentElement.dataset.return = ""; };
    const forward = () => { delete document.documentElement.dataset.return; };
    window.addEventListener("popstate", back);
    document.addEventListener("click", forward, true);
    return () => {
      window.removeEventListener("popstate", back);
      document.removeEventListener("click", forward, true);
      forward();
    };
  }, []);
  const detail = path.startsWith("/artwork/");
  const back = useGalleryReturn(detail ? path.split("/").at(-1)! : "");
  return <header className="masthead studio-mast" onKeyDown={event => {
    if (event.key === "Escape" && open) { setOpen(false); trigger.current?.focus(); }
  }} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
    <div className="wrap mast-inner">
      <Link className="signature" aria-label={studio.name} href="/#top" onClick={() => setOpen(false)} onNavigate={event => {
        // The sticky header can leave the existing page partly in view on a hash-only Next navigation.
        if (path !== "/" || window.location.search) return;
        event.preventDefault();
        if (window.location.hash !== "#top") window.history.pushState(null, "", "/#top");
        window.scrollTo({ top: 0, behavior: "instant" });
      }}>
        <Image src={studio.logoSrc} alt="" width={1086} height={864} loading="eager" unoptimized/>
      </Link>
      <button type="button" className="menu-toggle" ref={trigger} aria-label={open ? "Close menu" : "Open menu"}
        aria-controls="main-nav" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <X/> : <Menu/>}</button>
      <nav id="main-nav" aria-label="Main" className={open ? "is-open" : ""} onClick={() => setOpen(false)}>
        <div className="nav-wing">
        <Link aria-current={path === "/" || detail ? "page" : undefined} href={detail ? back : "/#collection"}>Gallery</Link>
        <Link aria-current={path === "/about" ? "page" : undefined} href="/about">About the artist</Link>
        </div>
        <div className="nav-wing">
        <Link href="/about#from-teaching-to-art">Workshops</Link>
        <Link className="commission-link" aria-current={path === "/commissions" ? "page" : undefined} href="/commissions">
          Commissions <ArrowUpRight size={16} aria-hidden/>
        </Link>
        </div>
      </nav>
      <Link className="quick-ask" href="/commissions" onClick={()=>setOpen(false)}>Enquire <ArrowUpRight size={14} aria-hidden/></Link>
    </div>
  </header>;
}
