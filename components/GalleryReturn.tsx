"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useSyncExternalStore } from "react";
import { returnURL } from "@/lib/studio/navigation";

const subscribe = () => () => {};
export function remember(origin: string, historyEntry = origin) {
  // Anchor the gallery entry itself. Detail links stay clean for sharing.
  if (window.location.pathname === "/") window.history.replaceState(null, "", historyEntry);
  try {
    sessionStorage.setItem("studio-origin", origin);
  } catch { /* Direct detail links also work without storage. */ }
}

export function useGalleryReturn(id: string) {
  return useSyncExternalStore(subscribe, () => {
    try { return returnURL(id, sessionStorage.getItem("studio-origin")); }
    catch { return "/#collection"; }
  }, () => "/#collection");
}

export function FooterGallery() {
  const path = usePathname();
  const href = useGalleryReturn(path.startsWith("/artwork/") ? path.split("/").at(-1)! : "");
  return <Link href={href}>Gallery</Link>;
}

export default function GalleryReturn({ id }: { id: string }) {
  const href = useGalleryReturn(id);
  return <Link className="text-link" href={href}><ArrowLeft size={16}/> Gallery</Link>;
}
