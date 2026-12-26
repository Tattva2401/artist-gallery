import { findPublished } from "@/app/actions/gallery";
import { studio } from "@/lib/studio-content";
import { sharePage, publicBase } from "@/lib/studio/sharing";
import CommissionForm from "./CommissionForm";

export const metadata = sharePage("/commissions", "Commission a painting | " + studio.name, studio.commissionIntro);

export default async function CommissionsPage({ searchParams }: { searchParams: Promise<{ artwork?: string | string[] }> }) {
  const { artwork } = await searchParams;
  const art = typeof artwork === "string" ? await findPublished(artwork) : null;
  return <CommissionForm key={artwork === undefined ? "general" : "ref-" + artwork}
    art={art} missing={artwork !== undefined && !art} base={publicBase()?.href}/>;
}
