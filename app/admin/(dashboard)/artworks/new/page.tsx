import ArtworkForm from "@/components/admin/ArtworkForm";
import { verifyAdmin } from "@/lib/auth";

export default async function NewArtwork() {
  await verifyAdmin();
  return <ArtworkForm/>;
}
