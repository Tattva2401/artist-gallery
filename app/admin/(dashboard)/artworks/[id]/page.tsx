import { categoryNames } from "@/app/actions/gallery";
import { catalogueQuery } from "@/lib/studio/admin-list";
import type { Search } from "@/lib/studio/navigation";
import { notFound } from "next/navigation";
import prisma from "@/lib/db";
import { verifyAdmin } from "@/lib/auth";
import ArtworkForm from "@/components/admin/ArtworkForm";

export const metadata = { title: "Edit painting" };

export default async function EditArtwork({ params, searchParams }: { searchParams: Promise<Search>; params: Promise<{ id: string }> }) {
  await verifyAdmin();
  const { id } = await params;
  const art = await prisma.artwork.findUnique({ where: { id }, omit: { imageUrl: true, imageHash: true } });
  if (!art) notFound();
  return <ArtworkForm categories={await categoryNames()} query={catalogueQuery(await searchParams)} key={art.updatedAt.toISOString()} art={art}/>;
}
