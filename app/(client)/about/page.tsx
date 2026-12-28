import { sharePage } from "@/lib/studio/sharing";
import Link from "next/link";
import { artistSections, studio } from "@/lib/studio-content";

import { gallery } from "@/app/actions/gallery";
import { PaintingImage } from "@/components/ArtworkImage";

export const metadata = sharePage("/about", `About ${studio.artistName} | ${studio.name}`, studio.shortBiography);
export const dynamic = "force-dynamic";

export default async function AboutPage() {
  const { works } = await gallery("", "", 1);
  const illustration = works[1] ?? works[0];
  return (
    <article className="bg-cream text-obsidian">
      <header className="wrap about-intro">
        <div>
          <p className="imprint">About the artist</p>
          <h1 className="studio-serif">{studio.artistName}</h1>
          <p>{studio.roles.split(" | ").join(" · ")}</p>
          <p className="metadata">{studio.location}</p>
          <blockquote>“Every artwork I create begins with an intention, and I hope that each painting leaves the viewer with a thought, a feeling, or a question of their own.”
            <cite>— {studio.artistName}</cite>
          </blockquote>
        </div>
        {illustration && <figure>
          <div className="about-art"><PaintingImage art={illustration} eager/></div>
          <figcaption><Link className="text-link" href={"/artwork/" + encodeURIComponent(illustration.id)}>Painting · {illustration.title} ↗</Link></figcaption>
        </figure>}
      </header>

      <div className="mx-auto grid max-w-6xl gap-10 px-6 py-10 sm:px-10 sm:py-16 lg:grid-cols-[215px_minmax(0,1fr)] lg:gap-16">
        <aside className="self-start lg:sticky lg:top-28">
          <nav aria-label="About page sections" className="border-b border-gold-antique/30 pb-6 lg:border-b-0 lg:border-r lg:pb-2 lg:pr-6">
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.15em] text-sapphire-peacock">On this page</p>
            <ul className="flex flex-wrap gap-x-5 gap-y-3 lg:flex-col">
              {artistSections.map((section) => (
                <li key={section.id}>
                  <a href={`#${section.id}`} className="text-sm leading-relaxed text-obsidian/75 underline decoration-gold-antique/60 underline-offset-4 transition-colors hover:text-sapphire-peacock focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sapphire-peacock">
                    {section.title}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </aside>

        <div className="min-w-0 max-w-[74ch]">
          {artistSections.map((section, index) => (
            <section
              key={section.id}
              id={section.id}
              aria-labelledby={`${section.id}-heading`}
              className={`scroll-mt-8 ${index === 0 ? "" : "mt-14 sm:mt-20"}`}
            >
              {section.id === "artist-statement" ? (
                <div className="bg-sapphire-peacock p-6 text-cream sm:p-10 lg:p-12">
                  <h2 id={`${section.id}-heading`} className="text-xs font-semibold uppercase tracking-[0.18em] text-gold-light">
                    {section.title}
                  </h2>
                  <blockquote className="mt-6 space-y-5">
                    {section.paragraphs.map((paragraph, paragraphIndex) => (
                      <p key={paragraph} className={paragraphIndex === 0 ? "studio-serif text-2xl leading-snug sm:text-3xl" : "text-base leading-[1.85] text-cream/90"}>
                        {paragraphIndex === 0 ? "“" : ""}{paragraph}{paragraphIndex === section.paragraphs.length - 1 ? "”" : ""}
                      </p>
                    ))}
                    <footer className="pt-4 text-sm font-medium text-gold-light">— {studio.artistName}</footer>
                  </blockquote>
                </div>
              ) : (
                <>
                  <h2 id={`${section.id}-heading`} className="studio-serif border-b border-gold-antique/40 pb-4 text-3xl leading-tight text-sapphire-peacock sm:text-[2.2rem]">
                    {section.title}
                  </h2>
                  <div className="mt-6 space-y-5 text-base leading-[1.85] text-obsidian/80 sm:text-lg">
                    {section.paragraphs.map((paragraph) => (
                      <p key={paragraph}>{paragraph}</p>
                    ))}
                  </div>
                </>
              )}
            </section>
          ))}

          <div className="mt-14 flex flex-wrap gap-3 border-t border-gold-antique/40 pt-8 sm:mt-16">
            <Link href="/#collection" className="inline-flex items-center justify-center bg-sapphire-peacock px-5 py-3 text-sm font-semibold text-cream transition-colors hover:bg-obsidian focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sapphire-peacock">
              Explore the gallery
            </Link>
            <Link href="/commissions" className="inline-flex items-center justify-center border border-sapphire-peacock px-5 py-3 text-sm font-semibold text-sapphire-peacock transition-colors hover:bg-sapphire-peacock hover:text-cream focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sapphire-peacock">
              Request a commission
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}
