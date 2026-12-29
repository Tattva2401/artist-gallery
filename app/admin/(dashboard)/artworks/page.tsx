import type { Prisma } from "@prisma/client";
import { publicFilter, supportedSource } from "@/app/actions/gallery";
import { catalogueQuery, pageBounds } from "@/lib/studio/admin-list";
import { single, type Search } from "@/lib/studio/navigation";
import Pager from "@/components/admin/Pager";
import Link from "next/link";
import prisma from "@/lib/db";
import { verifyAdmin } from "@/lib/auth";
import { hasKey, saleLabels, visibilityLabels } from "@/lib/studio/rules";
import { PaintingImage } from "@/components/ArtworkImage";
import VisibilityButton from "@/components/admin/VisibilityButton";

export const metadata = { title: "Paintings" };

export default async function Catalogue({ searchParams }: { searchParams: Promise<Search> }) {
  await verifyAdmin();
  const params = await searchParams;
  const q = single(params.q);
  const publication = hasKey(visibilityLabels, params.state) ? params.state : undefined;
  const saleStatus = hasKey(saleLabels, params.sale) ? params.sale : undefined;
  const where: Prisma.ArtworkWhereInput = {
      ...(publication === "PUBLISHED" ? await publicFilter() : { publication }), saleStatus,
      ...(q && { OR: ["title", "category", "medium"].map(field => ({
        [field]: { contains: q.replace(/[\\_%]/g, "\\$&"), mode: "insensitive" },
      })) }),
  };
  const total = await prisma.artwork.count({ where });
  const { page, pages, take, skip } = pageBounds(total, params.page);
  const query = catalogueQuery({ ...params, page: String(page) });
  const works = await prisma.artwork.findMany({
    where, take, skip,
    select: { id: true, updatedAt: true, title: true, altText: true, category: true, saleStatus: true, publication: true, imageUrl: true },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
  });

  const savedId = typeof params.saved === "string" && /^[a-zA-Z0-9-]{1,127}$/.test(params.saved) ? params.saved : "";
  const saved = savedId ? await prisma.artwork.findUnique({ where: { id: savedId },
    select: { id: true, title: true, publication: true, imageUrl: true } }) : null;
  return <>
    <div className="workspace-title"><div><h1>Paintings</h1><p className="metadata">Find a painting to edit, show or hide it.</p></div>
      <div className="actions"><Link href="/admin/artworks/batch" className="text-link">Add several</Link>
        <Link href={"/admin/artworks/new" + query} className="primary">Add a painting</Link></div>
    </div>
    <form className="catalogue-filters" action="/admin/artworks" key={[q, saleStatus, publication].join("/")}>
      <input type="search" aria-label="Search paintings" name="q" defaultValue={q} maxLength={100} placeholder="Search by title, category or medium"/>
      <select name="state" aria-label="Gallery visibility" defaultValue={publication ?? ""}><option value="">All gallery visibility</option>
        {Object.entries(visibilityLabels).map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select>
      <select name="sale" aria-label="Sale status" defaultValue={saleStatus ?? ""}><option value="">All sale statuses</option>
        {Object.entries(saleLabels).map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select>
      <button className="primary">Apply filters</button><Link href="/admin/artworks" className="text-link">Clear filters</Link>
    </form>
    <p className="metadata mb-4" role="status">{total} {total === 1 ? "painting" : "paintings"}</p>
    {saved && <section className="studio-notice" role="status">
      <div><strong>Saved: {saved.title}</strong><p>{saved.publication === "PUBLISHED" ? "Visible in the gallery." : saved.publication === "ARCHIVED" ? "In the private archive." : "Private draft. Visitors cannot see it."}</p></div>
      <div className="actions">
        {saved.publication === "PUBLISHED" && supportedSource(saved.imageUrl) && <Link className="text-link" href={"/artwork/" + saved.id}>View in gallery</Link>}
        <Link className="text-link" href={"/admin/artworks/" + saved.id + query}>{saved.publication === "DRAFT" ? "Open draft" : "Edit painting"}</Link>
      </div>
    </section>}
    {!works.length && <section className="paper studio-empty"><h2>{q || publication || saleStatus ? "No matching paintings" : "Your gallery is empty"}</h2><p>{q || publication || saleStatus ? "Try clearing the filters to see more paintings." : "Add a photo and title to get started."}</p>
      <Link className="text-link" href={q || publication || saleStatus ? "/admin/artworks" : "/admin/artworks/new"}>{q || publication || saleStatus ? "Clear filters" : "Add your first painting"}</Link></section>}
    <ul>{works.map(art => {
      const sample = !supportedSource(art.imageUrl);
      const summary = { id: art.id, title: art.title, updatedAt: art.updatedAt, publication: art.publication };
      return <li key={art.id} className="catalogue-row">
        <div className="mini">{sample ? "No preview" : <PaintingImage art={{ ...summary, altText: art.altText }}/> }</div>
        <div><h2><Link href={"/admin/artworks/" + art.id + query} className="painting-edit-link">{art.title}</Link></h2>
          <p className="metadata">{art.category} {art.id === params.saved && <strong role="status">Saved</strong>}</p>
        </div>
        <div><strong className={"studio-status visibility-" + art.publication}>{art.publication === "PUBLISHED" ? "In gallery" : art.publication === "DRAFT" ? "Private draft" : "Archived"}</strong><p className="metadata">{saleLabels[art.saleStatus]}</p></div>
        <div className="actions">
          {!sample && art.publication === "PUBLISHED" && <Link className="text-link" aria-label={"View on site " + art.title} href={"/artwork/" + art.id}>View on site</Link>}
          <Link className="text-link" aria-label={"Edit painting " + art.title} href={"/admin/artworks/" + art.id + query}>Edit painting</Link>
          <VisibilityButton art={summary}/>
        </div>
      </li>;
    })}</ul>
    <Pager page={page} pages={pages} path={"/admin/artworks" + query}/>
  </>;
}
