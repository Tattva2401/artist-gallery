import { pageBounds } from "@/lib/studio/admin-list";
import type { Search } from "@/lib/studio/navigation";
import Pager from "@/components/admin/Pager";
import Link from "next/link";
import prisma from "@/lib/db";
import { verifyAdmin } from "@/lib/auth";
import { hasKey, inquiryLabels } from "@/lib/studio/rules";
import InquiryStatusForm from "@/components/admin/InquiryStatusForm";

export default async function Inbox({ searchParams }: { searchParams: Promise<Search> }) {
  await verifyAdmin();
  const { state, page: requested } = await searchParams;
  const status = hasKey(inquiryLabels, state) ? state : undefined;
  const total = await prisma.commission.count({ where: { status } });
  const { page, pages, take, skip } = pageBounds(total, requested);
  const requests = await prisma.commission.findMany({
    where: { status }, take, skip, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  return <>
    <h1>Commission enquiries</h1>
    <p className="metadata">Website requests appear here. WhatsApp conversations stay in WhatsApp.</p>
    <nav className="filters my-6" aria-label="Filter enquiries">
      {Object.entries({ ALL: "All", ...inquiryLabels }).map(([key, label]) =>
        <Link key={key} aria-current={(status ?? "ALL") === key ? "page" : undefined}
          href={key === "ALL" ? "/admin/commissions" : "/admin/commissions?state=" + key}>{label}</Link>)}
    </nav>
    <p className="metadata mb-4" role="status">{total} {total === 1 ? "enquiry" : "enquiries"}</p>
    {!requests.length && <p className="paper">No enquiries in this view.</p>}
    {requests.map(item => <article className="paper inquiry" key={item.id}>
      <div className="workspace-title"><h2>{item.name}</h2>
        <time dateTime={item.createdAt.toISOString()}>{item.createdAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })} IST</time>
      </div>
      <a href={"mailto:" + encodeURIComponent(item.email).replace("%40", "@")} className="text-link">{item.email}</a>
      {item.requestedSize && <p className="mt-4">Dimensions · {item.requestedSize}</p>}
      <p className="story">{item.details}</p>
      <InquiryStatusForm id={item.id} status={item.status} version={item.updatedAt.toISOString()}/>
    </article>)}
    <Pager page={page} pages={pages} path={"/admin/commissions" + (status ? "?state=" + status : "")}/>
  </>;
}
