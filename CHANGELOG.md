# Changelog

## Studio release candidate · Unreleased

- Keep a featured painting in place across title changes and replacements using its saved ID.
- Restore interrupted edits and batch queues within the current studio tab. Recheck administrator access after uploading a photo.
- Recognise repeat enquiries after a referenced painting changes name. Keep the original caption in the inbox.
- Show the configured file limit before upload. Apply the same size check in both editors and on the server.
- Exercise migration, recovery and access changes using isolated fixtures.

## Phase 8 — 2026-12-26 (pre-release checkpoint)

- Opened the gallery with Kavita’s name and a full painting, followed by a responsive collection, personal introduction and commission invitation. Added restrained motion, reduced-motion styles and a studio sharing card.
- Linked large views across gallery pages and filters. Added zoom, keyboard navigation, image retry and return to the selected painting. Kept direct artwork URLs shareable.
- Added an explicit recovery path for unavailable enquiry references and transactional handling for duplicates and limits. Added stable pagination, clearer editor feedback and separate batch outcomes in the studio.
- Aligned preview and upload image processing. Reduced newly generated thumbnail sizes. Added isolated regressions for the gallery, sharing, uploads, status changes, recovery and enquiries.
- Improved field contrast and admin touch targets. Kept keyboard focus in the viewer at collection boundaries and restored the originating painting after screen rotation.
- Fixed metadata-only saves, early editor interaction, mobile filter clipping, retry focus and return from the collection to the opening.
- Stabilised narrow captions during font loading, lowered offscreen image priority and restored focus after interrupted or successful enquiries. All 23 tests and the offline proof passed. Slow 4G loading remains above target in development.
- Prepared the authorised main-branch source checkpoint with automatic Vercel Git deployment disabled on main. Documented the deferred domain purchase and architecture-first release plan.
- [Local QA](PHASE_8_QA.md) records the Chrome results and signed-in lifecycle, final rerun and remaining device checks. The database, original files, environment, dependency versions and Git history remain unchanged.

## Studio showcase checkpoint — 2026-12-25 (pre-release)

Checkpoint branch: `checkpoint/studio-showcase-2026-12-25`. Baseline: `17c88d9`. This is a development save point, not a production release or an applied database migration.

### Changed

- Transferred the approved editorial branding, artist biography and contact copy; adopted the circular logo, web emblem, favicon and locally hosted fonts.
- Converted the public marketplace into an artwork-focused portfolio, with sale status independent of publication visibility, accessible browsing and contextual commission enquiries.
- Reworked the authenticated studio into a practical artwork catalogue and enquiry inbox with image validation, safe drafts, publishing, archiving, editing, batch intake and duplicate handling.
- Added artist-confirmed sold status and working metadata for the 26 distinct artworks (28 local source files, including two duplicates). The originals remain outside Git and still need an approved connected import.
- Added editable WhatsApp click-to-chat links using the approved public number, with the structured enquiry form retained.
- Added an additive Prisma catalogue migration, preflight SQL, private artwork media handling, stricter administrator checks, and disabled the destructive demo seed. Historical commerce data and the existing PostgreSQL/Supabase configuration are retained.
- Added isolated local test, preview, intake and review tooling. See [README](README.md) and [project roadmap](PROJECT_ROADMAP.md) for operating instructions and release gates.

### Verification and limitations

- Checkpoint re-verification: ESLint, TypeScript and all 11 isolated checks passed (including both migration baselines and the full 26-work intake). The production Webpack build and Prisma validation passed during the preceding local implementation. These are not tests against the connected database.
- Real browser QA, staging with genuine Auth/Storage, production schema and policy preflight, backups, artist caption approval, placeholder review and the real catalogue import remain open.
- No live data changes, storage uploads, or release were authorised for this checkpoint. The original environment files, artwork sources and local test output are ignored by Git; the backup of these remains a separate responsibility.
- The checkpoint branch has automatic Vercel Git deployments disabled in `vercel.json`. Production deployment settings for other branches are unchanged. Merge/release only with separate approval.
