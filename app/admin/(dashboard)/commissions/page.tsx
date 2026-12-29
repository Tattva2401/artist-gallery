import { pageBounds } from "@/lib/studio/admin-list";
import type { Search } from "@/lib/studio/navigation";
import Pager from "@/components/admin/Pager";
import Link from "next/link";
import prisma from "@/lib/db";
import { verifyAdmin } from "@/lib/auth";
import { hasKey, inquiryLabels } from "@/lib/studio/rules";
import InquiryStatusForm from "@/components/admin/InquiryStatusForm";

export const metadata = { title: "Painting enquiries" };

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
    <h1>Painting enquiries</h1>
    <p className="metadata">Read requests sent through your website and reply by email.</p>
    <nav className="filters my-6" aria-label="Filter enquiries">
      {Object.entries({ ALL: "All", ...inquiryLabels }).map(([key, label]) =>
        <Link key={key} aria-current={(status ?? "ALL") === key ? "page" : undefined}
          href={key === "ALL" ? "/admin/commissions" : "/admin/commissions?state=" + key}>{label}</Link>)}
    </nav>
    <p className="metadata mb-4" role="status">{total} {total === 1 ? "enquiry" : "enquiries"}</p>
    {!requests.length && <section className="paper studio-empty"><h2>{status ? "No " + inquiryLabels[status].toLowerCase() + " enquiries" : "No enquiries yet"}</h2><p>{status ? "See all enquiries to review other requests." : "New requests from your website will appear here."}</p>{status && <Link className="text-link" href="/admin/commissions">See all enquiries</Link>}</section>}
    {requests.map(item => <article className="paper inquiry" key={item.id} aria-labelledby={"request-" + item.id}>
      <div className="workspace-title"><div><h2 id={"request-" + item.id}>{item.name}</h2><span className={"studio-status inquiry-" + item.status}>{hasKey(inquiryLabels, item.status) ? inquiryLabels[item.status] : "Needs review"}</span></div>
        <time dateTime={item.createdAt.toISOString()}>{item.createdAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })} IST</time>
      </div>
      <a href={"mailto:" + encodeURIComponent(item.email).replace("%40", "@")} aria-label={"Reply by email to " + item.name} className="text-link">Reply by email</a><p className="metadata">{item.email}</p>
      {item.requestedSize && <p className="mt-4">Dimensions · {item.requestedSize}</p>}
      <p className="story">{item.details}</p>
      <InquiryStatusForm id={item.id} status={item.status} version={item.updatedAt.toISOString()}/>
    </article>)}
    <Pager page={page} pages={pages} path={"/admin/commissions" + (status ? "?state=" + status : "")}/>
  </>;
}
