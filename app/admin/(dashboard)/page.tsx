import Link from "next/link";
import prisma from "@/lib/db";
import { verifyAdmin } from "@/lib/auth";
import { publicFilter } from "@/app/actions/gallery";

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
      <h1>Studio overview</h1>
      <Link className="primary" href="/admin/artworks/new">Add artwork</Link>
    </div>
    <div className="stats">
      {[
        ["Published paintings", live, "/admin/artworks?state=PUBLISHED"],
        ["Sold on display", sold, "/admin/artworks?state=PUBLISHED&sale=SOLD"],
        ["Drafts", drafts, "/admin/artworks?state=DRAFT"],
        ["Pending enquiries", pending, "/admin/commissions?state=PENDING"],
      ].map(([label, value, href]) => <Link className="paper" key={href} href={String(href)}>
        <span>{label}</span><strong>{value}</strong>
      </Link>)}
    </div>
    <div className="actions"><Link className="text-link" href="/admin/artworks">Manage catalogue</Link>
      <Link className="text-link" href="/admin/artworks/batch">Import several paintings</Link></div>
  </>;
}
