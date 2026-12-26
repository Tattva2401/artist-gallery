# Tattva Art Studio

Kavita Brijesh Rajput’s portfolio and commission enquiries. The Next.js application uses Prisma with PostgreSQL, Supabase Auth and server-managed Supabase Storage. Webpack and the locally cached Inter and Playfair Display fonts keep production builds independent of Google Fonts.

## Phase 8 local review

See [the QA report](PHASE_8_QA.md) for measured results, fixes and the remaining browser checks. This implementation is a pre-release source checkpoint. The artist appreciated the visual direction in local review. Connected work and deployment remain separate; see [RELEASE_PLAN.md](RELEASE_PLAN.md).

- Start at `/` and try **Explore the collection**. The opening features *Cranes in Moonlight* by its image fingerprint when eligible, with a published fallback. It counts toward the 12 works on page one. Filters and search show matching paintings directly.
- Tap the painting or its expand icon for a close view. The arrows move through the matching collection, including across pages. Use **Zoom in** for a scrollable view and **Fit painting** to return. Escape closes the viewer. The title and **View details** open the individual painting. Gallery returns to the selected work when the browser has retained that visit.
- **Request a commission** carries the artwork into the form. If it becomes unavailable, continue without the painting to retain the draft and review before sending. The WhatsApp link opens a separate editable conversation. A form submission writes to the inbox only.
- Check the sharing artwork at `/studio-card`. A configured public HTTPS origin enables absolute links. The disposable preview leaves it blank. A fresh preview generates new IDs and derivative images at startup. Reuse an existing session if it holds work to review.

## Version-control checkpoint

The [changelog](CHANGELOG.md) and [roadmap](PROJECT_ROADMAP.md) document the pre-release studio checkpoint on `checkpoint/studio-showcase-2026-12-25`. Automatic Vercel Git deployment is disabled on both that branch and `main` by `vercel.json`. The main source checkpoint is not a production release. Re-enable automatic production deployment only with separate release approval. The original local artwork folder, local test state and credentials are deliberately excluded from Git. Keep separate backups of the originals and connected data.

## Review locally

Use Node 22.14 or compatible and the lockfile in this directory. After a clean install, run `npx prisma generate` with a local placeholder `DIRECT_URL` if needed. The Prisma configuration reads this setting even when generating types.

- `npm run intake` checks the originals in `mom's artworks/` against the SHA-256 manifest without changing them. There are 28 JPEGs representing 26 distinct files. The folder stays outside Git and deployment uploads.
- `npm run preview` starts a disposable local gallery at `http://127.0.0.1:3187` on a computer that permits loopback listeners. It uses in-memory PostgreSQL, a local Auth and Storage simulation, and synthetic sign-in credentials printed in the terminal. Visit `/admin/login` in the same preview. Closing the process discards its edits. The preview uses the working captions and artist-confirmed sold status for the 26 matching images. New files are excluded until reviewed.
- `npm run review` builds the application and generates static proofs in `.studio-local/review/` using the local originals, with no listening port. Open `gallery-1.html`, `gallery-2.html`, `gallery-3.html`, `detail.html`, `enquiry.html`, `about.html`, `list.html`, `edit.html` and `inbox.html` individually. These are layout proofs only. They contain copies of the artwork, stay local and have no active app session. Use the running preview to test interactions.
- `npm test` runs the isolated Prisma and server-action checks, including both migration baselines, uploads, duplicate handling, authorisation, publishing, media visibility, enquiries and the complete intake when original photos are available. The tests substitute Auth and Storage and use in-process PostgreSQL. No configured remote database participates.
- `npm run lint`, `npm run typecheck` and `npm run build` are the static and production checks. The build generates the Prisma client. It does not migrate or seed.
- `npm run dev` and `npm start` target the configured backend. Keep those commands separate from preview work. Editing in a connected workspace affects its actual records.

## Studio workflow

1. Sign in at `/admin/login`. Open **Artworks** and choose **Add artwork** for one painting or **Import several** for a batch.
2. Pick a JPEG, PNG or WebP of up to 12 MB and 40 megapixels. Review the image and supply a title. Choose an existing category or enter a new one. The editor warns before following a link with unsaved changes. Save before using browser history. Add medium, dimensions with units, year, category, description and accessible image text when known. The studio keeps the original file. The server uploads a display image and a thumbnail to private storage.
3. Batch intake shows separate saved, skipped, pending and failed counts. New works are private drafts. Review a saved painting or exact duplicate using its link. Remove a failed file or retry the unfinished files. Matching files in `lib/studio/intake.json` get suggested descriptions, categories, working titles and their confirmed sold status. Other images start with the neutral **On display** status. Verify each title, especially any **Untitled** draft. A visually identical re-encoded file may have a different hash.
4. Choose availability and visibility independently. **Published** appears in the gallery. **Draft** and **Archived** stay private on this site. **Sold out** keeps the painting on display. Save and use **View on site** to check it. An archived item can return to draft. Replaced files remain in private storage for recovery. There is no permanent-delete button.
5. Open **Enquiries** to review form requests in India time. Both lists have 12 entries per page and preserve filters as you move between pages. Change the status or use the email link to reply. The form accepts up to three different requests per email in 15 minutes and suppresses identical retries during that window. After an interrupted submission, retry with the same details. WhatsApp opens an editable draft addressed to Kavita. Chat messages stay in WhatsApp. The site does not send automatic email or copy those chats into the database.

## Connected environment

Keep secrets outside Git. The checked-in development tools never require a real service key to run isolated tests.

| Setting | Use |
| --- | --- |
| `DATABASE_URL` and `DIRECT_URL` | Existing PostgreSQL runtime and Prisma migration connections |
| `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Existing Supabase project and public authentication key |
| `ADMIN_EMAIL` | Verified Supabase email allowed into the studio. A trusted `app_metadata.role` of `admin` also grants access. Customer-editable metadata never grants access. |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only access to private artwork objects. Never expose this value to a browser or use a public prefix. |
| `STUDIO_URL` | Optional public HTTPS origin for sharing, sitemap entries and WhatsApp references. Leave empty locally. |

Create a **private** bucket named `studio-artworks` in the approved environment. Allow the generated WebP objects and confirm its size limit covers both derivatives. Review existing Storage policies for overly broad access. Browsers request `/media/[id]`, which checks publication or administrator access. Published pages only receive catalogue fields. Previously public legacy files in the old `artworks` bucket may still be accessible by their original URLs. Review those separately before promising privacy.

## Data review and release gates

The original migration and the previous Prisma schema diverged. The new migration handles the missing catalogue fields and a missing Commission table while keeping CommissionRequest and legacy commerce tables intact. It leaves old paintings as drafts with neutral availability. It enables row-level security on Artwork and Commission and revokes direct grants on these two tables from standard Supabase browser roles when present. The Prisma connection must have the necessary table access. Other consumers and pre-existing policies require review.

1. Confirm the target with the owner. Run the read-only queries in `prisma/studio-preflight.sql` against an authorised copy. Review migration history, table owners, column types, policies, bucket settings, legacy dependencies and linked orders. Check whether other clients rely on the two tables. Avoid printing environment values or customer details.
2. Take a restorable database backup and separate storage snapshot. Test restoration on an isolated project. Record the previous Git release and retain both original files and private derivatives.
3. Compare the migration with the actual schema and existing grants. Test the migration on the copy, verify administrator access, and check anonymous denial. Preserve the branch history. Never reset or force-push a schema to reconcile migration drift. The disabled demo seed is intentionally unusable.
4. Check the legacy gallery against the original collection before publishing. Unsplash samples are excluded from the gallery. Archive only confirmed samples through the admin UI. Titles alone are insufficient evidence. The prior seed referenced Midnight Serenade, Ethereal Bloom and Crimson Horizon. No automatic record or bucket cleanup is scheduled.
5. Review a representative set, then the rest of the 26 paintings. Confirm captions with Kavita, check the public count and verify dimensions and sale labels. Review old private object versions and failed upload candidates against backups and current references before any deletion.
6. Test mobile, tablet and desktop interactions, keyboard and screen-reader navigation, a slow connection, sign-in/out, storage failures and commission handling. Check the WhatsApp destination on a device without sending a message. Establish an enquiry retention policy and operational spam protection before launch.
7. Obtain separate approval before any changes to the existing database, storage import, push or deployment. For rollback, suspend new writes, preserve any incoming enquiries and new files, return to the prior application version and restore tested snapshots or reconcile the additive changes on a copy. A Git rollback alone does not restore data, access grants or object versions.

## Structure and ownership

Public pages live under `app/(client)`. The protected studio lives in `app/admin/(dashboard)` with the login outside that layout. `lib/studio-content.ts` holds public identity, contact and artist copy. `lib/studio/` holds intake data, validation and image handling. `lib/legacy/` preserves disconnected commerce routines for reference. The new application exposes no checkout, price editor or customer registration workflow.

Artworks © Kavita Brijesh Rajput, Tattva Art Studio. All rights reserved. See `app/fonts/OFL.txt` for font credits and licence terms.
