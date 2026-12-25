import type { MetadataRoute } from "next";
import prisma from "@/lib/db";
import { published } from "./actions/gallery";
export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.STUDIO_URL;
  if (!base) return [];
  const works = await prisma.artwork.findMany({ where: published, select: { id: true, updatedAt: true } });
  return [
    ...["/", "/about", "/commissions"].map(path => ({ url: new URL(path, base).href })),
    ...works.map(work => ({ url: new URL("/artwork/" + work.id, base).href, lastModified: work.updatedAt })),
  ];
}
