import type { MetadataRoute } from "next";
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin/","/admin"] },
    ...(process.env.STUDIO_URL && { sitemap: new URL("/sitemap.xml", process.env.STUDIO_URL).href }),
  };
}
