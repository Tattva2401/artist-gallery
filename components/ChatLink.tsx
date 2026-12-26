import { publicBase } from "@/lib/studio/sharing";
import { MessageCircle, ArrowUpRight } from "lucide-react";
import { studio } from "@/lib/studio-content";
import { whatsappLink } from "@/lib/studio/rules";

export default function ChatLink({ art }: { art?: { id: string; title: string } | null }) {
  const base = publicBase();
  const url = art && base ? new URL("/artwork/" + encodeURIComponent(art.id), base).href : undefined;
  return <a className="chat" target="_blank" rel="noopener noreferrer" href={whatsappLink(studio.whatsApp, art?.title, url)}>
    <MessageCircle size={19}/> Enquire on WhatsApp <ArrowUpRight size={16}/>
  </a>;
}
