import Link from "next/link";
import { FooterGallery } from "./GalleryReturn";
import { studio } from "@/lib/studio-content";
import { whatsappLink } from "@/lib/studio/rules";

export default function Footer() {
  return <footer className="site-footer">
    <div className="wrap foot-grid">
      <div><div className="studio-serif text-2xl mb-2">{studio.name}</div><p>{studio.location}</p></div>
      <nav aria-label="Footer">
        <FooterGallery/>
        <Link href="/about">About the artist</Link>
        <Link href="/about#from-teaching-to-art">Workshops</Link>
        <Link href="/commissions">Commissions</Link>
        <a target="_blank" rel="noopener noreferrer" href={whatsappLink(studio.whatsApp)}>WhatsApp ↗</a>
      </nav>
      <p className="rightline">© {new Date().getFullYear()} {studio.artistName}. All rights reserved.</p>
    </div>
  </footer>;
}
