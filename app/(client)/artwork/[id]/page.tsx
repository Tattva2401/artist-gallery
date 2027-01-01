import { sharePage } from "@/lib/studio/sharing";
import GalleryReturn from "@/components/GalleryReturn";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { findPublished } from "@/app/actions/gallery";
import { offerPrice } from "@/lib/studio/offers";
import { saleLabels } from "@/lib/studio/rules";
import { studio } from "@/lib/studio-content";
import ArtworkImage from "@/components/ArtworkImage";
import ChatLink from "@/components/ChatLink";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const art = await findPublished((await params).id);
  if (!art) return { title: "Painting unavailable" };
  const title = art.title + " | " + studio.artistName;
  const description = art.description.slice(0, 180) || art.altText || studio.galleryIntro;
  return sharePage("/artwork/" + encodeURIComponent(art.id), title, description, "/media/" + encodeURIComponent(art.id));
}

export default async function ArtworkPage({ params }: Props) {
  const art = await findPublished((await params).id);
  if (!art) notFound();
  const details = [["Medium", art.medium], ["Dimensions", art.dimensions], ["Year", art.year], ["Collection", art.category]];
  return <article className="wrap detail">
    <GalleryReturn id={art.id}/>
    <div className="detail-layout">
      <ArtworkImage art={art} full eager/>
      <section>
        <span className={"sale status-" + art.saleStatus}>{art.saleStatus==="SOLD" && art.offers.length ? "Original sold" : saleLabels[art.saleStatus]}</span>
        <h1>{art.title}</h1>
        <Link href="/about">{studio.artistName}</Link>
        {art.description && <p className="story">{art.description}</p>}
        <dl>{details.map(([key, val]) => val ? <div key={key}><dt>{key}</dt><dd>{val}</dd></div> : null)}</dl>
        {art.offers.length > 0 && <section className="art-offers" aria-label="Sizes and prices">
          <h2>Sizes &amp; prices</h2>
          <ul>{art.offers.map((row,i)=><li key={i}>
            <span>{row.type}{row.width && <small>{row.width} × {row.height} {row.unit}</small>}</span>
            <strong>{offerPrice(row)}</strong>
          </li>)}</ul>
        </section>}
        <Link className="primary" href={"/commissions?artwork=" + encodeURIComponent(art.id)}>Request a commission <ArrowUpRight size={17}/></Link>
        <ChatLink art={art}/>
      </section>
    </div>
  </article>;
}
