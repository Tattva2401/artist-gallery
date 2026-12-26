# Tattva Art Studio — Project Roadmap

**Baseline:** 25 December 2026
**Status** — Phase 8 implementation checkpoint, 26 December 2026. Public and signed-in browser journeys and isolated tests passed. The final rerun passed. Verification remains partial for cold performance, real devices and baseline evidence.
**Product owner:** Kavita Brijesh Rajput (artist); Tattva Rajput (studio website administrator)

**Next session** — Start with the [release-readiness plan](RELEASE_PLAN.md) and finish the outstanding [Phase 8](PHASE_8.md) checks. The work descends from checkpoint `7374f67`. Architecture and operational readiness come before domain purchase. The checklist below records the earlier phases.

This is a living implementation plan. Record each new requirement, decision, and completed phase here. Do not treat suggestions marked proposed as approved.

## 1. Product direction

Tattva Art Studio showcases Kavita’s paintings and accepts commission enquiries.

Kavita's creative brief, as relayed by Tattva: “unique, artistic vibes, should not be boring, should not look ai generated, should have class and panache, should look like an expensive artist's website gallery.” [Phase 8, section 2](PHASE_8.md#artists-own-creative-brief) translates this into public-page design and review criteria.

- Showcase Kavita's real paintings, artistic journey, and past work in a curated gallery.
- Preserve the portfolio even after a painting has been sold. Show a discreet under-image "Sold out" label for confirmed sold pieces. For artwork whose sale status is unconfirmed or which is displayed but not for sale, use an accurate neutral status rather than claiming a sale.
- Generate interest and commission inquiries through a direct WhatsApp conversation or the existing commission form.
- Let the studio administrator add, edit, and publish artwork from the admin panel without touching source code, SQL, or the Supabase console.
- Give the artist a website that is credible, polished, fast, accessible, and manageable as her collection grows.

### Scope boundaries

- Keep public checkout, carts, price selection, customer registration and payment prompts outside the showcase unless the artist requests them later.
- Preserve the existing Next.js project, Git history, Supabase/PostgreSQL connection and authentication, Prisma schema/history, and existing records. Retire the public commerce experience safely without destroying its stored data; assess narrow additive schema changes only when necessary.
- No deployment, push, re-seeding, production data mutation, irreversible deletion, or migrations against the existing database without explicit approval. Develop and test changes locally with safe test data or isolated staging where possible.
- Use only artwork images and facts supplied or confirmed by Kavita/Tattva. Never confuse sample rows with genuine paintings. Do not invent sales, reviews, credentials, or availability.

## 2. Original implementation audit

The following baseline describes the code when the eight editorial files were transferred. Sections 3–5 track subsequent implementation and testing.

| Area | Existing foundation | Required change / finding |
| --- | --- | --- |
| Gallery | Prisma artwork catalogue, newest-first pagination and lightbox | Cards use print prices or "Original Available" instead of the existing artwork availability value. Every card sets image priority; fixed 4:5 cover crops paintings. Error fallback is indistinguishable from an empty gallery. |
| Artwork detail | Individual artwork routes | Still contains print variants, prices, checkout, terms and UPI flow. Rebuild as an editorial artwork record with meaningful metadata, accurate status and optional contextual inquiry. |
| Public navigation/footer | Recently transferred brand and About copy | Remove login/signup and marketplace messaging from public navigation. Confirm real social/contact details, replace placeholder links, review claims about prints, shipping and payment. |
| Branding | Existing cream, navy and antique-gold design tokens; editorial serif | New local PNG assets `public/logo_final.png` and `public/art.png` are present. Shared brand content still references `/logo.jpeg`. Confirm which new asset is the canonical logo and derive appropriately sized web assets without modifying originals. |
| Admin catalogue | Upload-to-Supabase, create/edit/delete, availability checkbox, variants | New form requires price/size/stock and always creates an available artwork. Edit form cannot replace the image. Add simple artwork publishing, preview, searchable/manageable status, safe archive/hide and error handling. |
| Catalogue data | Artwork fields: title, description, imageUrl, dimensions, category, isAvailable | Availability alone cannot distinguish a confirmed sale from a hidden draft or exhibition-only piece. Keep publication visibility separate from genuine sale status; consider additive fields only after agreeing the model. |
| Commissions | Public form writes Commission records; admin can update Pending/Accepted/Declined | Add WhatsApp option, form-side and server-side validation, anti-spam, robust feedback, and a practical inbox workflow. WhatsApp conversations remain in WhatsApp by owner decision. The studio inbox handles website-form enquiries only. |
| Authorization | Supabase auth and admin server-action checks | Admin guard has permissive fallback when ADMIN_EMAIL is absent and considers user metadata. Make it fail closed; require trusted authorization, verify action and storage access, and test non-admin denial. |
| Data safety | Existing Prisma seed script and delete action | Seed deletes all order items, orders, variants and artwork before inserting sample paintings. Never run it against valuable data. Existing delete fallback sets isAvailable=false (not a true hide/archive), so sold works and archived works would be conflated. |
| Engineering | TypeScript and ESLint scripts; Next image configuration | Type checking is configured to be ignored during Next builds; remove that bypass once checks are consistently passing. Add repeatable QA, robust errors, and performance checks. |
| Existing records | Database schema and integration are present | Actual live rows, saved orders, storage files, RLS policies and customer accounts have not been inspected. Get authorized, read-only inventory before deletion, migration or imports. |

## 3. Phased delivery plan

### Phase 0 — Establish safe working baseline (P0)

- [x] Preserve original environment files, transferred editorial changes, logo source files, and Git history.
- [x] Inventory routes, existing features and known issues; verify local baseline lint and type checks.
- [x] Decide production-versus-development DB/storage boundaries; confirm an isolated test environment or safe fixtures.
- [ ] Audit existing records/storage read-only with authorization; identify sample records and any real work/order history.
- [x] Document a backup and rollback process before any future schema/data changes.
- [x] Neutralize the risk of the destructive demo-seed workflow; require explicit environment protections before any use.

**Exit:** safe local iteration plan, confirmed data boundary, no real records changed, agreed project scope.

### Phase 1 — Catalogue foundations and public commerce retirement (P0)

- [x] Keep publication separate from availability. Tattva confirmed all 26 original images represent sold paintings. New images default to private drafts and neutral availability.
- [x] Use one authoritative status mapping for the public card, artwork detail and admin table. Sold artworks remain visible when published; archived/draft artworks do not.
- [x] Allow catalogue records without commerce variants, supporting current rows without loss.
- [x] Remove customer-facing price, purchase and registration paths from the showcase and review old routes/actions for intentional safe retirement. Preserve historical records and backend configuration.
- [x] Correct archive and delete semantics; keep restoration possible.
- [x] Require a verified allowlisted email or trusted administrator role and check server inputs.
- [ ] Verify remote bucket permissions and existing Supabase policies on an authorised copy.
- [x] If additive schema changes are necessary, write a migration and rollback plan and ask before applying it to the live database. Do not infer historical sale or visibility status from ambiguous data.

**Exit:** published artworks and genuine status display consistently; public shopping is absent; non-admin users cannot mutate the catalogue; existing data is preserved.

### Phase 2 — A genuinely usable studio admin (P0/P1)

- [x] Make adding a painting a short, intuitive workflow: select/drop an image → preview → enter details → choose truthful sale status → save draft or publish.
- [x] Require title and image for new entries. Keep the story, category, dimensions, medium, year and alt text optional.
- [x] Remove mandatory prices/stock from the main creation flow.
- [x] Add image replacement, thumbnails, upload progress, type/size validation, retry and clear inline errors; handle partial uploads and database-write failures safely.
- [x] Provide a searchable, filterable catalogue and accurate status indicators, edit/publish/unpublish/archive actions, confirmation for destructive actions, and a visible View on site link.
- [x] Simplify dashboard to useful counts: published paintings, sold works, drafts and pending commission inquiries rather than sales/order metrics.
- [x] Improve mobile usability, authentication/logout, empty/loading/error states and keyboard access.
- [x] Add efficient multi-image intake with a draft queue or import manifest after single-item editing works reliably. Detect duplicates and avoid accidental double publication; review each painting before publishing.

**Exit:** a nontechnical administrator can create, preview, update, mark the sale status, hide and republish an artwork, entirely through the admin UI. Test on desktop and mobile using isolated data.

### Phase 3 — Public gallery and artwork experience (P1)

- [x] Refine the homepage into an artwork-first portfolio with a concise brand introduction and curated gallery.
- [x] Show paintings with their original composition respected; avoid unintended cropping, stretching, heavy overlays and excessive animations.
- [ ] Use the artist-approved titles, image, dimensions and genuine sale status. Keep "Sold out" modest and consistent below confirmed sold artworks.
- [x] Add useful category filters/search and clear ordering if the collection warrants them; distinguish load errors from empty results.
- [x] Improve artwork detail pages with larger faithful images, available metadata, accessible image viewer and a commission/inquiry call to action.
- [x] Ensure lightbox supports keyboard dismissal, focus management, descriptive controls, and appropriate mobile sizing.
- [x] Fix image loading, responsive sizes, layout shifts, pagination/concurrent fetch handling and broken-image behavior.
- [x] Preserve the transferred About page content and workshop link; use genuine photography only if provided.

**Exit:** visitors can browse the full published body of work, understand the status of each piece, view images without losing important composition, and enquire in a clear way.

### Phase 4 — Commission inquiries (P1)

- [x] Present two equally clear routes: "Enquire on WhatsApp" and the existing structured commission form.
- [x] Confirm the artist-approved WhatsApp business/contact number in international format; store public contact in one shared configuration location. Do not publish an unconfirmed number.
- [x] Use an opt-in click-to-chat link with editable prefilled text, e.g. "Hello Kavita, I came across Tattva Art Studio and would like to enquire about a custom painting." When linked from a painting, include its title and, if useful, its public page link.
- [x] Make clear that the website form submits a request, while WhatsApp opens a conversation the visitor sends themselves. No requirement to create an account.
- [x] Validate form payloads server-side; add abuse protection, duplicate-submission prevention, accessible feedback, and a clear success/retry state.
- [x] Add newest-first enquiry management, status filters and email reply links.
- [ ] Agree on the retention period and handling of personal information.
- [ ] Decide whether website-form notification (email or other approved method) is needed. Messaging integration is optional, not required for click-to-chat.

**Exit:** form requests arrive reliably in the admin inbox; WhatsApp opens the correct chat on supported desktop/mobile devices with correct editable text; form and chat workflows do not pretend to send anything before the user submits.

### Phase 5 — Visual identity, formatting and responsive polish (P1)

- [x] Choose canonical approved logo and correct variants from supplied files. Preserve originals and produce web-optimized assets/favicon with intact proportions and colors.
- [x] Use one visual system across public pages: warm cream, deep sapphire/navy, antique gold, readable editorial typography, consistent spacing and buttons. Do not lock colors before artist approval.
- [x] Reduce header/footer visual bulk, improve navigation/active states and harmonize commission, gallery and detail page styling.
- [x] Remove unverified social, email, payment, print and shipping claims.
- [ ] Add social or email links only after confirmation.
- [ ] Polish mobile (320px+), tablet and desktop breakpoints; contrast, keyboard navigation, touch targets and reduced-motion behavior.
- [x] Update relevant page titles, descriptions, favicon, sharing preview metadata, sitemap/robots strategy and appropriate admin no-index behavior.

**Exit:** cohesive visual identity and responsive pages, no dead navigation or placeholder branding, artist-approved visual direction.

### Phase 6 — Real collection intake and placeholder cleanup (P0 before launch)

- [x] Match all 28 source files against 26 SHA-256 entries. Record duplicates, proposed captions and confirmed sale status. Leave unknown physical metadata blank.
- [x] Establish naming conventions and a repeatable non-destructive image optimization process. Preserve masters; produce thumbnails and display assets without altering artwork colors or proportions.
- [x] Exercise the full 26-work catalogue in a disposable PostgreSQL database, including the two duplicate submissions.
- [ ] Review the gallery visually at phone, tablet and desktop widths.
- [ ] Import through the authorised connected admin after backing up the target environment. Review and publish each draft.
- [ ] Produce a reviewed list of placeholder/sample records and associated assets (seed includes Midnight Serenade, Ethereal Bloom, Crimson Horizon with Unsplash URLs; these are clues, not proof of currently deployed records).
- [ ] Hide/archive specifically approved placeholders first; never broadly delete by title alone or run the destructive seed. Permanently remove items/objects only after approval, backup and dependency checks.
- [ ] Cross-check final gallery count against the approved manifest, and ensure no real paintings or historical orders are lost.

**Exit:** actual artist-approved collection visible; no sample stock images, fake captions, or unsupported sale statuses; admin maintains ongoing updates.

### Phase 7 — QA, optimization and release readiness (P0 gate)

- [x] Run TypeScript, full ESLint and production build in a safe test context; eliminate ignored build errors.
- [ ] Test public navigation, gallery loading/filtering, artwork links, image viewer, honest status and both commission routes.
- [x] Exercise authentication decisions, uploads, draft lifecycle, error recovery, commissions and inbox changes with isolated services.
- [ ] Repeat the interactive flows on a staging copy with real Supabase sessions and storage policies.
- [ ] Test empty/loading/error states, broken files, slow connections, mobile touch interactions, keyboard focus, contrast and screen-reader labels.
- [ ] Measure representative mobile/desktop performance and image payload; optimize until gallery browsing is smooth on typical connections.
- [ ] Confirm no unintended data mutations, no secret exposure, no orphaned/unintended uploads, and no public purchase surface or placeholder content.
- [x] Refresh README with showcase purpose, admin workflow, safe development and handoff instructions.
- [x] Produce a release-readiness checklist for artist review. Obtain separate explicit approval for migrations, committing/pushing/deployment; do not perform them merely because QA passes.

**Exit:** documented QA results and explicit human review; ready for an approved future release, not deployed.

## 4. Studio decisions and handoff

- Tattva selected the circular emblem from `public/logo_final.png` and confirmed the public WhatsApp contact in `lib/studio-content.ts`. The web emblem and favicon are derivatives. The source files are unchanged.
- All 26 supplied works are sold. Each SHA-256 match carries this status. The proposed titles, categories and image descriptions in `lib/studio/intake.json` are for artist review. The file-to-hash mapping is in `tests/intake-manifest.json`.
- Public gallery pages show 12 paintings at a time with category and text filters. Both gallery environments use the same server-side lead selection for the unfiltered opening. The remaining works use creation order with a stable ID tie-breaker.
- The website stores form enquiries only. WhatsApp opens a message draft, and all subsequent conversations are managed in WhatsApp. Tattva confirmed on 26 December 2026 that WhatsApp logging, mirroring and inbox integration are out of scope. Notifications for website-form enquiries and a retention period are undecided.
- Kavita appreciated the updated visual direction during her local review. Tattva identified `tattva-art-studio.in` as a proposed custom domain. Tattva deferred domain purchase until the website architecture and workflows have been validated. Registration, hosting-plan review, DNS configuration and release remain subject to owner decisions and separate approval. Attach the domain only when the intended production deployment and database are ready; update the public HTTPS origin and verify sharing, sitemap and auth settings at release.
- The prior seed was disabled. The new migration enables row-level security and revokes direct browser-role grants on Artwork and Commission. Test existing consumers and the Prisma role on a staging copy before any connected migration.
- The previous migration and ORM disagree on legacy commerce tables. The catalogue upgrade preserves those tables and leaves old artwork records private until reviewed. The README covers backups, configuration, file recovery and release steps.

## 5. Local verification and remaining release work

- [x] TypeScript, ESLint, Prisma validation and the production Webpack build passed. The alternative Turbopack build stalled in the restricted environment.
- [x] Eleven checks passed, including tests of both starting schemas, untrusted users, duplicate submissions, failed uploads and a simulated database rejection. The tests used PostgreSQL in memory with local Auth and Storage substitutes.
- [x] The test gallery returned 26 distinct sold works on three pages. First three preview thumbnails totalled 539 KiB. Offline HTML proofs are generated by `npm run review` under `.studio-local/review/`.
- [x] At the original implementation review, rechecked the environment, logo and painting files by checksum. HEAD was then `17c88d9`. The subsequent checkpoint is recorded in section 6.
- [ ] Complete physical device and screen-reader checks. Chrome preference emulation passed. Signed-in Chrome passed locally. Check for a running preview before starting another.
- [ ] Verify the private bucket, service key, administrator identity, public URL, Supabase rules and backup on an authorised target. See `prisma/studio-preflight.sql` and the release checklist in the README.
- [ ] Obtain artist approval of working captions. Verify actual placeholder rows and linked orders, import the real collection and confirm published counts in the connected environment.
- [ ] Obtain separate authorisation for release. Nothing has been deployed.

## 6. Version-control checkpoint — 25 December 2026

- The owner authorised a Git save point only. Commit `7374f67` on `checkpoint/studio-showcase-2026-12-25` is based on `17c88d9`. Tattva reported completing the push. See [CHANGELOG.md](CHANGELOG.md) for the checkpoint scope and remaining release gates.
- Preserve `main` and history; do not deploy, apply the migration, import actual records or change environment values. The branch-specific Vercel guard prevents automatic Git deployment of the checkpoint.
- Supabase remains the existing database, auth and storage provider. If its PostgreSQL service becomes unsuitable, Neon can be considered as a database-only replacement using Prisma's pooled runtime and direct migration connections, with backups and isolated validation first. Auth and storage migration would be separate work. No provider migration has been authorised.

## 7. Phase 8 local work — 26 December 2026

- [x] Compared two openings at phone and laptop sizes. Chose *Cranes in Moonlight* as the working lead. Integrated the emblem’s circular linework, Kavita’s words, a responsive exhibition layout and a quiet closing pair. All 26 confirmed sold works remain reachable.
- [x] Added keyboard and pointer viewing across filtered pages, optional zoom, return to the selected painting, accessible gallery controls, artist and enquiry pages, motion preferences and a studio sharing card.
- [x] Added reference recovery, repeat-submission protection, bounded catalogue and inbox pages, category suggestions, clearer draft and replacement feedback, and separate batch outcomes. No schema or service change.
- [x] Verified the public Chrome journey at phone and laptop sizes, the three gallery pages, admin and inbox behaviour in disposable tests and the production build. See [the test record](PHASE_8_QA.md) for the exact coverage.
- [x] Reran checks after the caption, focus and image priority fixes. All 23 tests, the build and the separate gallery proof passed.
- [ ] Repeat the Slow 4G test on an isolated production build and check physical touch, the soft keyboard and screen-reader navigation. See [the local checklist](PHASE_8.md) for the baseline evidence gap. Section 8 stays on hold.


## 8. Main source checkpoint and next phase — 26 December 2026

- Tattva authorised committing the current Phase 8 website and advancing GitHub `main` without rewriting history. This authorisation covers the source snapshot and plans only; it does not cover live deployment, connected data or storage changes, or purchasing and connecting a domain.
- To preserve the release boundary, `vercel.json` disables automatic Git deployments from both `main` and the existing checkpoint branch. Only re-enable the production branch after separate release approval.
- The proposed custom domain is deferred. Finish production-like local checks, confirm the hosting and database architecture, and rehearse migration and operations on an authorised isolated target first.
- Follow [RELEASE_PLAN.md](RELEASE_PLAN.md) for the next milestones, evidence and approval gates. The original paintings, private configuration, local proofs and database history stay outside any new source upload.
