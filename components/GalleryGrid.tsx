import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import type { Painting } from "@/app/actions/gallery";
import ArtworkImage from "@/components/ArtworkImage";
import { saleLabels } from "@/lib/studio/rules";

export default function GalleryGrid({ works }: { works: Painting[] }) {
  return <ul className="paintings">
    {works.map((art, index) => <li key={art.id}>
      <ArtworkImage art={art} eager={index < 3}/>
      <div className="caption-row">
        <Link className="art-title" href={"/artwork/" + art.id} prefetch={false}>
          <h2>{art.title}</h2><ArrowUpRight size={17} aria-hidden/>
        </Link>
        <span className={"sale status-" + art.saleStatus}>{saleLabels[art.saleStatus]}</span>
      </div>
      {(art.medium || art.year) && <p className="metadata">{[art.medium, art.year].filter(Boolean).join(" · ")}</p>}
    </li>)}
  </ul>;
}
