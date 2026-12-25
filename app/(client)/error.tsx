"use client";
import Link from "next/link";
export default function PageError({ reset }: { reset: () => void }) {
  return <section className="wrap blank" role="alert">
    <h1>We couldn’t load this page</h1>
    <p>Try again in a moment, or contact the studio directly.</p>
    <button className="primary" onClick={reset}>Try again</button>{" "}
    <Link className="text-link" href="/commissions">Contact the studio</Link>
  </section>;
}
