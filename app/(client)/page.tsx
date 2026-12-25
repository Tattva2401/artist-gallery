import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { gallery } from "@/app/actions/gallery";
import GalleryGrid from "@/components/GalleryGrid";
import { studio } from "@/lib/studio-content";

type Params = Record<string, string | string[] | undefined>;

export default async function HomePage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const category = typeof params.category === "string" ? params.category.slice(0, 60) : "";
  const page = Math.max(1, Math.floor(Number(params.page)) || 1);
  const { works, categories, total, pages, current } = await gallery(q, category, page);
  function href(filter: string, number = 1, query = q) {
    const p = new URLSearchParams();
    if (filter) p.set("category", filter);
    if (query) p.set("q", query);
    if (number > 1) p.set("page", String(number));
    return p.size ? "/?" + p : "/";
  }
  return <div className="wrap collection">
    <header className="gallery-lead">
      <h1>The Collection</h1>
      <p>Original paintings by <Link href="/about">{studio.artistName}</Link></p>
    </header>
    <div className="tools">
      <nav className="filters" aria-label="Filter paintings">
        {["", ...categories].map(value => <Link key={value} prefetch={false}
          href={href(value)} aria-current={category === value ? "page" : undefined}>
          {value || "All works"}
        </Link>)}
      </nav>
      <form role="search" className="search" action="/" key={q + "/" + category}>
        {category && <input type="hidden" name="category" value={category}/>}
        <button aria-label="Search" type="submit"><Search size={18}/></button>
        <input type="search" aria-label="Search paintings" name="q" placeholder="Search paintings" defaultValue={q} maxLength={100}/>
        {q && <Link aria-label="Clear search" href={href(category, 1, "")}><X size={18}/></Link>}
      </form>
    </div>
    {q && <p className="mb-6 text-sm break-words" role="status">{total} {total === 1 ? "result" : "results"} for “{q}”</p>}
    {works.length ? <GalleryGrid works={works}/> :
      <section className="blank"><h2>{q || category ? "No matching paintings" : "The collection is being prepared"}</h2>
        <Link className="text-link" href={q || category ? "/" : "/commissions"}>{q || category ? "Clear filters" : "Enquire about a commission"}</Link>
      </section>}
    {pages > 1 && <nav aria-label="Gallery pages" className="pages">
      {current > 1 && <Link href={href(category, current - 1)} aria-label="Previous page"><ChevronLeft size={18}/></Link>}
      {Array.from({ length: pages }, (_, i) => i + 1).filter(n => n === 1 || n === pages || Math.abs(n-current) <= 1)
        .map(n => <Link key={n} prefetch={false} aria-current={n === current ? "page" : undefined} href={href(category, n)}>{n}</Link>)}
      {current < pages && <Link href={href(category, current + 1)} aria-label="Next page"><ChevronRight size={18}/></Link>}
    </nav>}
    <section className="meet"><h2>Meet {studio.artistName}</h2>
      <p>{studio.shortBiography}</p><Link className="text-link" href="/about">Read her story <ArrowRight size={16}/></Link>
    </section>
  </div>;
}
