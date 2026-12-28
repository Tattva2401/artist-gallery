import Link from "next/link";

export default function Pager({ page, pages, path }: { page: number; pages: number; path: string }) {
  if (pages < 2) return null;
  function href(n: number) {
    const [pathname, query] = path.split("?");
    const params = new URLSearchParams(query);
    if (n > 1) params.set("page", String(n));
    else params.delete("page");
    return pathname + (params.size ? "?" + params : "");
  }
  return <nav aria-label="List pages" className="admin-pager">
    {page > 1 && <Link className="text-link" href={href(page - 1)}>← Previous</Link>}
    <span>Page {page} of {pages}</span>
    {page < pages && <Link className="text-link" href={href(page + 1)}>Next →</Link>}
  </nav>;
}
