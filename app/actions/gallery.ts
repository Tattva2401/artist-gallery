import { cache } from "react";
import type { Prisma } from "@prisma/client";
import prisma from "@/lib/db";

const card = {
  id: true, title: true, category: true, medium: true, year: true, altText: true,
  saleStatus: true, updatedAt: true, imageWidth: true, imageHeight: true,
} satisfies Prisma.ArtworkSelect;

export type Painting = Prisma.ArtworkGetPayload<{ select: typeof card }>;
export const published = { publication: "PUBLISHED", NOT: { imageUrl: { startsWith: "https://images.unsplash.com/" } } } satisfies Prisma.ArtworkWhereInput;

export const findPublished = cache((id: string) => prisma.artwork.findFirst({
  where: { ...published, id }, select: { ...card, dimensions: true, description: true },
}));

export async function gallery(query: string, category: string, page: number) {
  const where: Prisma.ArtworkWhereInput = {
    ...published,
    ...(category && { category }),
    ...(query && { OR: ["title", "category", "medium", "altText"].map(field => ({
      [field]: { contains: query.replace(/[\\_%]/g, "\\$&"), mode: "insensitive" },
    })) }),
  };
  const size = 12;
  const [total, categories] = await Promise.all([
    prisma.artwork.count({ where }),
    prisma.artwork.findMany({
      where: { ...published, category: { not: null } }, select: { category: true },
      distinct: ["category"], orderBy: { category: "asc" },
    }),
  ]);
  const pages = Math.max(1, Math.ceil(total / size));
  const current = Math.min(pages, page);
  const works = await prisma.artwork.findMany({
    where, select: card, take: size, skip: (current - 1) * size,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  return { works, total, pages, current, categories: categories.flatMap(c => c.category ? [c.category] : []) };
}
