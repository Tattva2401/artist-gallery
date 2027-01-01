import { galleryPageSize as size } from "@/lib/studio/navigation";
import { openingSelection } from "@/lib/studio/selection";
import { publicOffers } from "@/lib/studio/offers";
import { cache } from "react";
import type { Prisma } from "@prisma/client";
import prisma from "@/lib/db";
import { legacySource, isManagedKey } from "@/lib/studio/images";

const card = {
  id: true, title: true, category: true, medium: true, year: true, altText: true,
  saleStatus: true, updatedAt: true, imageWidth: true, imageHeight: true,
} satisfies Prisma.ArtworkSelect;

export type Painting = Prisma.ArtworkGetPayload<{ select: typeof card }>;
const newest = [{ createdAt: "desc" }, { id: "desc" }] satisfies Prisma.ArtworkOrderByWithRelationInput[];

export function supportedSource(url: string) {
  return isManagedKey(url) || Boolean(legacySource(url));
}

// Only legacy/unsupported rows need URL parsing. Keep normal pagination and counts in PostgreSQL.
export const publicFilter = cache(async (): Promise<Prisma.ArtworkWhereInput> => {
  const exceptions = await prisma.$queryRaw<{id: string; imageUrl: string}[]>`
    SELECT id, "imageUrl" FROM "Artwork" WHERE publication = 'PUBLISHED'
    AND "imageUrl" !~ '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$'`;
  const excluded = exceptions.filter(row => !supportedSource(row.imageUrl)).map(row => row.id);
  return { publication: "PUBLISHED", ...(excluded.length && { id: { notIn: excluded } }) };
});

export const findPublished = cache(async (id: string) => {
  if (!id || id.length > 127 || id.includes("\0")) return null;
  const row = await prisma.artwork.findFirst({
    where: { publication: "PUBLISHED", id }, select: { ...card, offers: true, dimensions: true, description: true, imageUrl: true },
  });
  if (!row) return null;
  const { imageUrl, offers, ...painting } = row;
  return supportedSource(imageUrl) ? { ...painting, offers: publicOffers(offers, row.saleStatus) } : null;
});

export async function categoryNames(where: Prisma.ArtworkWhereInput = {}) {
  const rows = await prisma.artwork.groupBy({
    by: ["category"], where: { ...where, category: { not: null } }, orderBy: { category: "asc" },
  });
  return rows.flatMap(row => row.category ? [row.category] : []);
}

export async function gallery(query: string, requested: string, page: number) {
  const published = await publicFilter();
  const categories = await categoryNames(published);
  const category = categories.includes(requested) ? requested : categories.find(name => name.toLowerCase() === requested.toLowerCase()) ?? "";
  const where: Prisma.ArtworkWhereInput = {
    ...published, ...(category && { category }),
    ...(query && { OR: ["title", "category", "medium", "altText"].map(field => ({
      [field]: { contains: query.replace(/[\\_%]/g, "\\$&"), mode: "insensitive" },
    })) }),
  };
  const [total, preferred] = await Promise.all([
    prisma.artwork.count({ where }),
    query || category ? null : prisma.artwork.findFirst({ where: { AND: [published, openingSelection()] }, select: card }),
  ]);
  const pages = Math.max(1, Math.ceil(total / size));
  const current = Number.isSafeInteger(page) ? Math.min(pages, Math.max(1, page)) : 1;
  // The featured work occupies the first slot but is excluded from this query.
  // Page one needs 11 more paintings, so page two must skip only those 11.
  const works = await prisma.artwork.findMany({
    where: preferred ? { AND: [where, { id: { not: preferred.id } }] } : where,
    select: card, take: preferred && current === 1 ? size - 1 : size,
    skip: Math.max(0, (current - 1) * size - Number(Boolean(preferred))), orderBy: newest,
  });
  if (preferred && current === 1) works.unshift(preferred);
  return { works, total, pages, current, categories, category };
}
