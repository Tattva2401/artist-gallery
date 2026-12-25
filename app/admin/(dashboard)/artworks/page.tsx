import Link from "next/link";
import prisma from "@/lib/db";
import { verifyAdmin } from "@/lib/auth";
import { hasKey, saleLabels, visibilityLabels } from "@/lib/studio/rules";
import { PaintingImage } from "@/components/ArtworkImage";
import VisibilityButton from "@/components/admin/VisibilityButton";

type Params = { q?: string; state?: string; sale?: string; saved?: string };
export default async function Catalogue({ searchParams }: { searchParams: Promise<Params> }) {
  await verifyAdmin();
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const publication = hasKey(visibilityLabels, params.state) ? params.state : undefined;
  const saleStatus = hasKey(saleLabels, params.sale) ? params.sale : undefined;
  const works = await prisma.artwork.findMany({
    where: {
      publication, saleStatus,
      ...(q && { OR: ["title", "category", "medium"].map(field => ({
        [field]: { contains: q.replace(/[\\_%]/g, "\\$&"), mode: "insensitive" },
      })) }),
    },
    select: { id: true, updatedAt: true, title: true, altText: true, category: true, saleStatus: true, publication: true, imageUrl: true },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
  });

  return <>
    <div className="workspace-title"><h1>Artworks</h1>
      <div className="actions"><Link href="/admin/artworks/batch" className="text-link">Import several</Link>
        <Link href="/admin/artworks/new" className="primary">Add artwork</Link></div>
    </div>
    <form className="catalogue-filters" action="/admin/artworks" key={[q, saleStatus, publication].join("/")}>
      <input type="search" aria-label="Search catalogue" name="q" defaultValue={q} maxLength={100} placeholder="Search the catalogue"/>
      <select name="state" aria-label="Visibility" defaultValue={publication ?? ""}><option value="">All visibility</option>
        {Object.entries(visibilityLabels).map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select>
      <select name="sale" aria-label="Availability" defaultValue={saleStatus ?? ""}><option value="">All availability</option>
        {Object.entries(saleLabels).map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select>
      <button className="primary">Filter</button><Link href="/admin/artworks" className="text-link">Reset</Link>
    </form>
    <p className="metadata mb-4" role="status">{works.length} {works.length === 1 ? "painting" : "paintings"}</p>
    {!works.length && <p className="paper">No paintings found. Check the filters or add a painting.</p>}
    <ul>{works.map(art => {
      const sample = art.imageUrl.startsWith("https://images.unsplash.com/");
      const summary = { id: art.id, updatedAt: art.updatedAt, publication: art.publication };
      return <li key={art.id} className="catalogue-row">
        <div className="mini">{sample ? "Sample" : <PaintingImage art={{ ...summary, title: art.title, altText: art.altText }}/> }</div>
        <div><h2>{art.title}</h2>
          <p className="metadata">{art.category} {art.id === params.saved && <strong role="status">Saved</strong>}</p>
        </div>
        <div><strong>{visibilityLabels[art.publication]}</strong><p className="metadata">{saleLabels[art.saleStatus]}</p></div>
        <div className="actions">
          {art.publication === "PUBLISHED" && <Link className="text-link" href={"/artwork/" + art.id}>View on site</Link>}
          <Link className="text-link" href={"/admin/artworks/" + art.id}>Edit</Link>
          <VisibilityButton art={summary}/>
        </div>
      </li>;
    })}</ul>
  </>;
}
