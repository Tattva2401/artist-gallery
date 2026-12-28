import { categoryNames } from "@/app/actions/gallery";
import { catalogueQuery } from "@/lib/studio/admin-list";
import type { Search } from "@/lib/studio/navigation";
import ArtworkForm from "@/components/admin/ArtworkForm";
import { verifyAdmin } from "@/lib/auth";

export const metadata = { title: "Add a painting" };

export default async function NewArtwork({ searchParams }: { searchParams: Promise<Search> }) {
  await verifyAdmin();
  return <ArtworkForm categories={await categoryNames()} query={catalogueQuery(await searchParams)}/>;
}
