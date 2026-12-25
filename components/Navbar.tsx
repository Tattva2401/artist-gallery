"use client";
import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { studio } from "@/lib/studio-content";

export default function Navbar() {
  const path = usePathname();
  return <header className="masthead">
    <div className="wrap mast-inner">
      <Link className="brand" href="/">
        <Image src={studio.logoSrc} alt="" width={66} height={66} loading="eager" unoptimized/>
        <span>{studio.name}</span>
      </Link>
      <nav aria-label="Main">
        <Link aria-current={path === "/" || path.startsWith("/artwork/") ? "page" : undefined} href="/">Gallery</Link>
        <Link aria-current={path === "/about" ? "page" : undefined} href="/about">About the artist</Link>
        <Link className="commission-link" aria-current={path === "/commissions" ? "page" : undefined} href="/commissions">
          Commissions <ArrowUpRight size={16} aria-hidden/>
        </Link>
      </nav>
    </div>
  </header>;
}
