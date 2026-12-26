# Tattva Art Studio · Release readiness

26 December 2026 · Owner decision: architecture and reliable workflows first. Defer the proposed `tattva-art-studio.in` purchase. Kavita appreciated the visual direction during local review.

## Starting point

The Phase 8 implementation passed 23 isolated tests, Prisma validation, lint, typechecking, a production build and a separate offline collection proof. Chrome covered the public and signed-in admin journeys. Physical devices, full accessibility verification and production-like cold-load performance remain open. See [PHASE_8_QA.md](PHASE_8_QA.md). The source checkpoint proceeds on GitHub main with automatic Vercel Git deployment disabled. Neither the live application nor connected records are part of that source update.

## A. Complete local readiness

- [ ] Repeat the 885×689 cache-disabled Slow 4G test against a disposable **production** build (not Next development mode). Record LCP, CLS, INP, media/script/font transfer and request timing. Target LCP ≤2.5 s, CLS ≤0.1 and INP ≤200 ms under the agreed representative lab profile; record limitations and retest regressions.
- [ ] Exercise first visit, viewer, filters, detail, form and admin on real iPhone and Android where available, including rotation, touch, soft keyboard and uploads. Complete keyboard and screen-reader checks. Test a second browser engine if available. Record any concrete gap.
- [ ] Have Kavita try draft creation, correcting details, publishing, replacing an image and reviewing an enquiry in the disposable preview. Resolve any usability blockers and agree on the opening, copy and working captions.
- [ ] Rerun intake, lint, type checking, tests, Prisma validation, production build and offline proofs after any fixes. Maintain the regression report.

**Exit:** core journeys work reliably, no unresolved critical defects, remaining limitations explicitly accepted.

## B. Confirm architecture and operating requirements

Retain Next.js App Router + Prisma + PostgreSQL with Supabase Auth and private Storage by default. Avoid migrating to another provider unless an actual compatibility, cost or capacity issue warrants it.

- [ ] Verify the intended hosting plan is suitable for the commercial enquiry site, the owner budget, build/function limits and image upload limits, database connection pooling, storage capacity, bandwidth, backups and quotas. Compare alternatives only if needed.
- [ ] Decide an authorised staging environment with isolated credentials and data. Document its purpose, region, permissions and cost. Keep Vercel automatic Git deployment disabled until release approval.
- [ ] Document the production data path: browser → server → Prisma/PostgreSQL and private artwork media. Keep service credentials server-only. Confirm exact trusted admin identity and auth policy.
- [ ] Choose an enquiry retention policy and practical spam controls for website-form submissions. WhatsApp communications stay exclusively in WhatsApp; no mirroring or inbox integration.

**Exit:** agreed architecture, costs, access boundaries and staging design.

## C. Rehearse data migration and operations

**Separate approval required before accessing or changing connected services.**

- [ ] Obtain approval for read-only inventory of connected data and schema, policies, grants, bucket privacy, migration history, and dependencies on legacy commerce data. Use the documented preflight SQL. Never run the old demo seed.
- [ ] Take separate database and storage backups; verify restoration onto an isolated target. Do not disclose secrets or customer records in evidence.
- [ ] Rehearse the existing additive migration on the isolated copy. Check legacy records, real provider authentication and expiry, least privilege, private media access, transactional enquiry limits/concurrency and image/database failure recovery.
- [ ] Reconcile the 28 originals (26 unique sold works and two duplicates) against existing real records. Review caption and status metadata. Test import as private drafts, duplicate detection, review, publishing and safe archiving of confirmed sample records only.
- [ ] Test the staging deployment with authentic service policies and representative browsers. Record exact migrations and counts, performance, privacy checks, and rollback/restoration steps. No migration of the connected production environment yet.

**Exit:** staging rehearsal passes, tested backups and rollback available, explicit owner sign-off for production changes.

## D. Domain and controlled release

Once the architecture and workflows are properly set, confirm the domain spelling, registration availability, renewal costs, registrar and owner account. Purchase only with explicit approval. The current proposed name is `tattva-art-studio.in`.

- [ ] Obtain distinct approval for the production migration, imports and deployment. Take fresh backups, apply the tested migration and reconcile records and object references. Import and publish only artist-approved works.
- [ ] Deploy the reviewed production build to the approved environment. Re-enable automatic Vercel Git deployments on main only when the owner wants that behaviour. Keep the previous release and restore evidence available.
- [ ] After the intended deployment is ready, connect the approved domain using the hosting provider's recommended DNS records and HTTPS verification. Choose the canonical hostname and redirect its alternate. Configure `STUDIO_URL`, relevant Supabase Auth URL allowlists, metadata and sitemap.
- [ ] Test the actual domain from external desktop and phone browsers: gallery count, artwork details, media, WhatsApp destination and share card (no unsolicited messages), enquiry submission, inbox, sign-in and publication controls.
- [ ] Hand over a short admin guide to Kavita and record ongoing maintenance, domain renewal, backup schedules, dependency updates and feedback handling.

**Exit:** approved live site under the owner's domain, verified production data, no unintended disclosures, recoverable deployment and operational ownership.

## Current authorisation

The owner authorised the source-only main-branch checkpoint and preparation of this plan. All paid services, domain purchases, live deployments, connected database/storage access or changes and production migration remain separate decisions. No action in C or D is authorised by this document alone.
