import { notFound } from "next/navigation";
import prisma from "@/lib/db";
import { verifyAdmin } from "@/lib/auth";
import ArtworkForm from "@/components/admin/ArtworkForm";

export default async function EditArtwork({ params }: { params: Promise<{ id: string }> }) {
  await verifyAdmin();
  const { id } = await params;
  const art = await prisma.artwork.findUnique({ where: { id }, omit: { imageUrl: true, imageHash: true } });
  if (!art) notFound();
  return <ArtworkForm key={art.updatedAt.toISOString()} art={art}/>;
}
