import Link from "next/link";
import { ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { gallery } from "@/app/actions/gallery";
import GalleryGrid from "@/components/GalleryGrid";
import { studio } from "@/lib/studio-content";
import { galleryURL, pageNumber, single, type Search as Params } from "@/lib/studio/navigation";

export default async function HomePage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const q = single(params.q);
  const requested = single(params.category, 60);
  const { works, categories, category, total, pages, current } = await gallery(q, requested, pageNumber(params.page));
  const opening = !!works.length && current === 1 && !q && !category && !requested;
  const Title = opening ? "h2" : "h1";
  const href = (filter: string, number = 1, query = q) => galleryURL(filter, number, query);
  const numbers = [...new Set([1, current - 1, current, current + 1, pages])].filter(n => n >= 1 && n <= pages);
  return <div className="collection">
    <GalleryGrid works={works} opening={opening} selection={{category, page: current, query: q, total}}>
      <header className="gallery-lead">
        <Title id="collection-title">The Collection</Title>
        <p role="status">{total} {total === 1 ? "painting" : "paintings"}{q && <> for “{q}”</>}
          {pages > 1 && <> · Page {current} of {pages}</>}</p>
      </header>
      {requested && !category && <p role="status">That collection is unavailable. Showing all categories.</p>}
      <div className="tools">
        <nav className="filters" aria-label="Filter paintings">
          {["", ...categories].map(value => <Link key={value} prefetch={false}
            href={href(value)} aria-current={category === value ? "page" : undefined}>{value || "All works"}</Link>)}
        </nav>
        <form role="search" className="search" action="/#collection" key={JSON.stringify([q,category])}>
          {category && <input type="hidden" name="category" value={category}/>}
          <button aria-label="Search" type="submit"><Search size={18}/></button>
          <input type="search" aria-label="Search paintings" name="q" placeholder="Search paintings" defaultValue={q} maxLength={100}/>
          {q && <Link aria-label="Clear search" href={href(category, 1, "")}><X size={18}/></Link>}
        </form>
      </div>
      {(q || requested) && <Link href="/#collection" className="text-link reset-all">Clear all filters <X size={15}/></Link>}
      {!works.length && <section className="blank"><h2>{q || category ? "No matching paintings" : "The collection is being prepared"}</h2>
        <Link className="text-link" href={q || category ? "/#collection" : "/commissions"}>{q || category ? "View all paintings" : "Enquire about a commission"}</Link>
      </section>}
    </GalleryGrid>
    {pages > 1 && <nav aria-label="Gallery pages" className="pages">
      {current > 1 && <Link href={href(category, current - 1)} aria-label="Previous page"><ChevronLeft size={18}/></Link>}
      {numbers.map(n => <Link key={n} prefetch={false} aria-current={n === current ? "page" : undefined} href={href(category, n)}>{n}</Link>)}
      {current < pages && <Link href={href(category, current + 1)} aria-label="Next page"><ChevronRight size={18}/></Link>}
    </nav>}
    <section className="wrap artist-note">
      <div><p className="imprint">About the artist</p><h2>{studio.artistName}</h2></div>
      <div><p>{studio.shortBiography}</p><Link className="text-link" href="/about">Read her story <ArrowRight size={16}/></Link></div>
    </section>
    <section className="invitation"><div className="wrap"><h2>Commission a painting</h2>
      <Link className="primary" href="/commissions">Share your idea with Kavita <ArrowUpRight size={18}/></Link></div>
    </section>
  </div>;
}
