import Link from "next/link";
import prisma from "@/lib/db";
import { verifyAdmin } from "@/lib/auth";
import { publicFilter } from "@/app/actions/gallery";

export const metadata = { title: "Your studio" };

export default async function Dashboard() {
  await verifyAdmin();
  const published = await publicFilter();
  const [live, sold, drafts, pending] = await Promise.all([
    prisma.artwork.count({ where: published }),
    prisma.artwork.count({ where: { ...published, saleStatus: "SOLD" } }),
    prisma.artwork.count({ where: { publication: "DRAFT" } }),
    prisma.commission.count({ where: { status: "PENDING" } }),
  ]);
  return <>
    <div className="workspace-title">
      <div><h1>Your studio</h1><p className="metadata">Manage paintings and enquiries for Tattva Art Studio.</p></div>
    </div>
    <div className="studio-tasks">
      <Link className="studio-task featured-task" href="/admin/artworks/new">
        <h2>Add a painting <span aria-hidden>↗</span></h2>
        <p>Choose a photo and title. Save it privately or show it in your gallery.</p>
      </Link>
      <Link className="studio-task" href="/admin/artworks">
        <h2>Manage paintings <span aria-hidden>↗</span></h2>
        <p>Edit details, mark a painting as sold or change what visitors can see.</p>
      </Link>
      <Link className="studio-task" href="/admin/commissions">
        <h2>Read enquiries <span aria-hidden>↗</span></h2>
        <p>Review requests from visitors and reply by email.</p>
      </Link>
    </div>
    <Link className="text-link batch-entry" href="/admin/artworks/batch">Add several paintings at once ↗</Link>
    <h2 className="studio-section-title">Gallery at a glance</h2>
    <div className="stats">
      {[
        ["Visible in gallery", live, "/admin/artworks?state=PUBLISHED"],
        ["Sold on display", sold, "/admin/artworks?state=PUBLISHED&sale=SOLD"],
        ["Private drafts", drafts, "/admin/artworks?state=DRAFT"],
        ["Pending enquiries", pending, "/admin/commissions?state=PENDING"],
      ].map(([label, value, href]) => <Link className="paper" key={href} href={String(href)}>
        <span>{label}</span><strong>{value}</strong>
      </Link>)}
    </div>

  </>;
}
