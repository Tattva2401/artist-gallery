# Changelog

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
