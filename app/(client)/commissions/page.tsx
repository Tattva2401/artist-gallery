import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { findPublished } from "@/app/actions/gallery";
import ChatLink from "@/components/ChatLink";
import { studio } from "@/lib/studio-content";
import CommissionForm from "./CommissionForm";

export const metadata = { title: "Commission a painting | " + studio.name, description: studio.commissionIntro };

export default async function CommissionsPage({ searchParams }: { searchParams: Promise<{ artwork?: string }> }) {
  const { artwork } = await searchParams;
  const art = typeof artwork === "string" && artwork.length < 128 ? await findPublished(artwork) : null;
  return <div className="wrap commissions">
    <Link className="text-link" href="/"><ArrowLeft size={16}/> Gallery</Link>
    <div className="commission-layout">
      <section>
        <h1>Commission a painting</h1>
        <p className="story">Work directly with {studio.artistName}. Tell her what you have in mind, from a favourite colour to the space where the painting will hang.</p>
        {art && <p className="reference">Inspired by <Link className="underline" href={"/artwork/" + art.id}>{art.title}</Link></p>}
        <ChatLink art={art}/>
        <p className="metadata">Opens a draft message you can edit and send.</p>
      </section>
      <CommissionForm artwork={art?.id}/>
    </div>
  </div>;
}
