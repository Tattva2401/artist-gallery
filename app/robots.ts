import { publicBase } from "@/lib/studio/sharing";
import type { MetadataRoute } from "next";
export default function robots(): MetadataRoute.Robots {
  const base = publicBase();
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin/","/admin"] },
    ...(base && { sitemap: new URL("/sitemap.xml", base).href }),
  };
}
