import type { Metadata } from "next";
import { studio } from "@/lib/studio-content";

export function publicBase() {
  try {
    const url = new URL(process.env.STUDIO_URL || "");
    if (url.protocol !== "https:" || url.username || url.password ||
        /^(localhost|127\..*|\[::1\])$/i.test(url.hostname)) return;
    return new URL(url.origin);
  } catch { return; }
}

export function sharePage(path: string, title: string, description: string, image = "/studio-card") : Metadata {
  const base = publicBase();
  if (!base) return { title, description };
  const url = new URL(path, base);
  return {
    title, description, metadataBase: base, alternates: { canonical: url },
    openGraph: { url, title, description, siteName: studio.name, type: "website", locale: "en_IN",
      images: [{ url: new URL(image, base), alt: title }] },
  };
}
