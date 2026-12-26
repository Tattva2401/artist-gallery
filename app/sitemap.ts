import { publicBase } from "@/lib/studio/sharing";
import type { MetadataRoute } from "next";
import prisma from "@/lib/db";
import { publicFilter } from "./actions/gallery";
export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = publicBase();
  if (!base) return [];
  const published = await publicFilter();
  const works = await prisma.artwork.findMany({ where: published, select: { id: true, updatedAt: true } });
  return [
    ...["/", "/about", "/commissions"].map(path => ({ url: new URL(path, base).href })),
    ...works.map(work => ({ url: new URL("/artwork/" + encodeURIComponent(work.id), base).href, lastModified: work.updatedAt })),
  ];
}
