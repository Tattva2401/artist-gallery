"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export default function AdminNav() {
  const current = usePathname();
  return <nav aria-label="Studio">
    {Object.entries({ "/admin": "Overview", "/admin/artworks": "Artworks", "/admin/commissions": "Enquiries" })
      .map(([href, label]) => <Link key={href} href={href}
        aria-current={current === href || (href !== "/admin" && current.startsWith(href + "/")) ? "page" : undefined}>
        {label}
      </Link>)}
  </nav>;
}
