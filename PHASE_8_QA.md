# Phase 8 · Final local QA report

26 December 2026 · **Partial verification. The full disconnected rerun passed.** The public visit, enquiry, inbox and signed-in painting lifecycle passed on the disposable preview. Section 8 stays on hold.

## Local review

**6D / 6E · Pass.** The repeat run after the same-page wordmark change passed intake, lint, type checking, 23 tests, Prisma validation, the production build and one offline proof. See `.studio-local/phase8/resume-final.log`.

**6C · Next check.** Repeat the cache-disabled Slow 4G measurement on an isolated production build when local listeners are available. Keep the test on disposable fixtures. The development run missed the LCP target. Use the existing [disposable preview](http://127.0.0.1:3187/) if running. Otherwise run `npm run preview` from the project. Only use the isolated preview. The test session is signed out. Before the final pass there were two private drafts and three synthetic enquiries. Two further offline recovery checks used the same synthetic details. Both reached confirmation after reconnecting. The final inbox count was not rechecked. No user process was stopped. A new preview starts fresh.

Review the opening, final pair, About, referenced enquiry and `/studio-card`. The lead, captions, descriptions and age wording are working choices for later artist review.

## Environment and evidence

- macOS, Node 22.14.0, npm 10.9.2, Next 16.2.10 Webpack, Prisma 7.8.0. Working tree on `checkpoint/studio-showcase-2026-12-25` at `7374f67`, including the existing roadmap edits and untracked Phase 8 brief. Local changes cover public and studio routes, shared components, styles, preview processing, tests and documentation.
- Chrome on the owner’s existing loopback development preview. Disposable local Auth, Storage and PostgreSQL fixtures. Two attempts to start a separate preview were **Blocked** by listener EPERM. The existing process was left intact. No live services, real imports, migration of connected data, outbound messages, commits, pushes or deployment.
- Ignored local evidence under `.studio-local/phase8/` includes `before/` with eight original HTML proofs, `spread390.jpg`, `spread1280.jpg`, `portrait390.jpg`, `portrait1280.jpg` for composition studies, `card.png`, `baseline.log`, `final.log` and `last.log`. Nine rebuilt standalone proofs under `.studio-local/review/` cover all gallery pages, detail, About, enquiry, editor, list and inbox. These are static renderings. Browser screenshots were inspected in-session, with no durable Chrome JPEG export. The original signed-in editor was unavailable for comparison.

## What was verified

| Scope | Outcome | Evidence and limits |
| --- | --- | --- |
| 1A–C, 6E | Pass | 28 originals, 26 distinct sold works, two duplicates. All 32 initial checksums including both logos and environment files matched. Git diff, status and untracked files reviewed. No dependency, configuration, migration or original asset changes. |
| 2A–J, 3A–B, 5A | Pass for normal Chrome viewing | Artist, full painting, caption and Explore visible at all specified opening sizes. At 390×844 the header shrank from 111 to 65 px and the painting starts around y149 instead of y368. At 320×568 the action ends at y553. At 844×390 the caption ends at y369. |
| 4A–B, 5B–C | Pass for pointer and keyboard paths | 12 + 12 + 2 distinct sold works. Checked displayed ratios for all 26. Nature 5, Nature plus moon 2. Clear search, clear all, reload, no matches, stale category with page 999, missing detail and all four retired commerce redirects. Viewer 12 ↔ 13 and 24 ↔ 25, 26 stops, Nature ends at 5. Detail, arrows, Tab, Escape, restoration and zoom rotation checked. |
| 4C–D, 5D | Pass | Six About anchors, Workshops, generic and artwork WhatsApp links including punctuation checked without sending. Required and optional fields, success, duplicate submission, expired links before and during submission, preserved input, matching inbox entry, IST, mailto, Pending → Accepted and count changes verified. Interruption tested in Chrome and fixtures. Limit rules tested in fixtures. |
| 4E–I, 5E–F | Pass for local lifecycle | Chrome denied login, direct protected routes, owner sign-in, refresh, sign-out, second-tab session loss, Back and direct editor denial. Non-admin and rejected writes after logout tested in fixtures. The independent in-app browser verified anonymous denial, publication, sale status, replacement, hidden detail, missing image and search exclusion. Real provider expiry remains outside the preview. |
| 4E–H | Pass | Tested 25 tied records and both last-page removals in fixtures. Original batch produced 26 private sold drafts and two skips, then 28 skips on replay. Chrome mixed import and retries below. |
| 4J–K, 6A–B | Pass in fixtures | Hash promotion from later pages, fallback after hiding or replacement, malformed sources, metadata and sitemap eligibility, HTTPS base and absent base, identity card, JPEG rotation, PNG, WebP, animation, corruption, empty files, 12 MB and 40 MP boundaries. Confirmed retry, failed cleanup and interrupted acknowledgement. Concurrent calls used a single-connection PGlite fixture. True multi-connection contention remains unverified. |
| 3C, 5A, 5G | Pass in Chrome | Motion preferences, blocked and delayed media, viewer recovery, throttled CPU, offline submission and final screenshots inspected. See the final browser pass. |
| 1D, 5C | Partial | Original signed-in baseline unavailable. Device emulation and keyboard checks passed. Physical touch remains unverified. |
| 6C | Fail on Slow 4G LCP | Caption movement fixed. Cold loading still exceeds the target in development. |
| 7B | Partial verification | Core journeys and all available automated checks passed. No known unresolved P0 defect in exercised paths. Section 8 remains on hold. |

**Chrome layout matrix.** Checked 320×568, 360×800, 390×844, 430×932, 768×1024, 1024×768, 844×390, 1280×800, 1440×900 and 1920×1080. Swept 579/580/581, 739/740/741, 919/920/921 and 939/940/941 at 820 high. No horizontal overflow on the opening, page three, About, detail or form. Also checked 640×400 reflow on the latter four. Full public journeys concentrated on 390 and 1280. Reviewed semantic headings, alt descriptions, labels, focus, live feedback and controls. Chrome logged development refresh and earlier lazy-image advisories. No new errors observed in the final sample.

**Not run in full** — Opera GX, Firefox, WebKit, real Android/iPhone, physical touch and soft keyboard, real OS settings, screen reader, exhaustive contrast and focus testing, exported network trace and production browser timings. Firefox did not open for testing. All phone profiles used Chrome on macOS. No installed independent browser runner was used. Viewer zoom and viewport resizing are separate from browser zoom.

### Resumed checks on 26 December

- **Studio** — Created a mobile draft with an 840×450 synthetic PNG, saved metadata and category case normalization, published, filtered, marked sold and replaced with a 490×490 WebP. Checked the new public alt and dimensions. Stale writes were rejected. Cancel preserved unsaved text. Confirmed unpublish, archive and restoration as a private draft. The public count returned to 26, all sold. Signed-out access was checked independently. Both tabs reached login on sign-out before another save was possible.
- **Batch** — Five selected files yielded one new draft, two duplicate skips and separate oversized and unreadable errors. The native picker excluded GIF. Server rejection covered by tests. Removed the oversized entry and retried. One failure remained, with no repeated success. Review opened the correct private draft.
- **Layout** — Login, overview, catalogue, new and existing editor, import results and inbox checked across 22 sizes. Additional catalogue checks around 420 and 520 passed. Keyboard traversed the editor through Save draft. Native Chrome zoom at 200% gave 720×344 with no horizontal overflow on home, viewer, detail, form and About. Restored 100% and reset viewport overrides. One rapid Next → View details click closed the viewer without navigation. Keyboard and pointer repeats passed at 200%, then pointer repeats passed at 1280 and 390. Monitor on the next pass.
- **Media** — With a public thumbnail already onscreen, the editor unpublished its synthetic work. The anonymous viewer reported an unavailable image. Retry while private stayed unavailable. Republishing and retrying loaded the full image without reloading. Confirmed the final unpublish and archive cycle.

- Checked contrast from the CSS colour values. Sapphire against ivory measured 13.76 to 1, muted text 5.76 to 1, gold text 4.55 to 1 and the focus outline 3.79 to 1. These are samples. Updated field borders and placeholder colours. Rechecked the 320×568 login and 390×844 search visually.
- Retested keyboard navigation at 390×844 and 1280×800, including both Nature boundaries and the standalone detail dialog. Chrome reported no warnings or errors in the retest sample.

## Visual review against Kavita’s brief

| Criterion | Decision and remaining limitation |
| --- | --- |
| Unique | *Cranes in Moonlight* connects the gold moon with the emblem’s circles. The alternative sapphire portrait opening at 390 and 1280 risked being mistaken for a likeness of Kavita. The lead remains a working choice. |
| Artistic | Full canvases, varied scale and the final pair preserve the signatures. The 25 portraits dominate the rhythm. Future wide works need visual review. |
| Engaging | The opening gives way to an exhibition, the artist’s voice and a direct invitation. Arrow navigation continues across pages. Real touch pacing remains untested. |
| Authentic | Only supplied art, emblem and approved words. The About illustration is labelled as a painting. Titles, alt text and “At 47” need future artist confirmation. |
| Class and panache | Playfair, Inter, warm ivory, sapphire and fine gold lines. At 320 the status wraps and short layouts omit the quote so the painting stays legible. |
| Gallery quality | Clear visual hierarchy, modest transitions and unclipped images. Some source photos limit enlarged sharpness. Slow connections and artist judgement remain open. |

## Defects and retests

| ID · severity · environment | Reproduction and expected behaviour | Observed → change → retest |
| --- | --- | --- |
| 2B · P1 · Chrome 844×390 | Rotate home, keep action and caption visible | Bottoms at 454/472 px → compact landscape layout → Pass at 311/369. |
| 2F–G · P1 · Chrome phone and laptop | Inspect signature and open immediately | Icon could obscure art and early click could do nothing → caption control, wait for hydration → Pass at 320, 390 and laptop. |
| 2G · P1 · Chrome 390 / 844 / 1280 | Rotate zoomed art and move beyond item 12 | Off-centre zoom and page boundary → recenter on resize and load adjacent filtered groups → Pass both boundaries and reverse. |
| 4A · P1 · Chrome 390 / 1280 / 1440 | Open Hummingbird on page two and return to it | Root link or caption over 3,100 px below viewport → anchored origin and validated return. Repeat visits exposed doubled fragments → resolve the last recognised anchor. Pass on repeated footer, Back and header returns with caption near y662, 610 and 663 on desktop. |
| 4C · P0 · Chrome phone and fixtures | Hide reference and keep draft for review | Silent loss → explicit continue option and server recheck → Pass, no automatic write. |
| 4J · P1 · Chrome and offline render | Inspect visible row loading | Lazy LCP warnings → eager first row off the opening and one high-priority work → Pass in repeated sample and markup test. |
| 6A/D · engineering | Run typecheck, proof generation and extended tests | Result union lacked optional flags, preload assertion counted hints then assumed one eager image on every page, lifecycle test added an accepted row to a tied fixture → explicit return type, separate preload and image checks, independent declined filter → Pass. |
| 5E / 6C · P1 · Chrome 320 and 844 | Tab through login and inspect field edges | Return link measured 22 px and input borders 1.70 to 1 on white → 44 px target and 3.67 to 1 border → Pass with all controls reachable, no horizontal overflow. |
| 5C · P1 · Chrome 390 and 1280 | Press Shift+Tab on Close, Tab on the last control or Enter on the last available arrow | Document body acquired focus → cycle Tab inside the dialog and move focus to the available arrow when its counterpart disables → Pass for first and last works, with Escape restoring the opener. |
| 3C / 5C · P1 · Chrome 1280, 390 and 844 | Open Butterfly and Hibiscus, resize then Escape | Returning control moved offscreen, originally y1202 on phone. First fix missed a scrolled-away header in landscape → ignore negative header offsets and centre only a fully offscreen opener → Pass in both orientations, desktop to phone and unchanged phone. Phone control at y149–774, landscape painting centred with both focus edges visible. |
| 4F · P0 · Chrome editor | Edit a draft without changing the image | Empty multipart placeholder blocked saving → omit absent selection, continue rejecting selected empty files → Pass in Chrome and regression test. |
| 4F · P1 · Chrome 390 | Check availability filter and restore confirmation | Clipped label and awkward wording → stack filters through 520 px and clarify private restoration → Pass at 390 and 521 and on repeat archive and restore. |
| 4F · P1 · Chrome desktop | Select Published immediately on editor entry | Button still said Save draft → disable editor and file controls until hydrated → Pass immediate selection, publication and server markup regression. First test called a client component directly. Corrected to render it with React. |
| 5C/G · P1 · anonymous 390 | Retry failed full image | Focus fell to body → focus a stable control → Pass on repeated failure and successful retry. Escape restored opener. |
| 2E · P1 · Chrome 1280 and 390 | Explore then click wordmark | Heading above viewport → explicit top anchor alone still missed on phones → handle same-page top navigation directly. Pass on repeat, mobile Back/Forward and Nature reset. Heading y90 and y267 respectively at 390 and 1280. |

## Measurements and checks

The largest generated thumbnail dropped from 313,580 to 272,426 bytes. Cranes fell from 236,070 to 207,340 bytes. The first three totalled 539 → 465 KiB. Fresh previews use the same rotation, sizing and quality as uploads. The running preview retained older derivatives.

Chrome development reload samples before the last navigation edits, without controlled cache clearing or throttling:

| Viewport | FCP / LCP | First input delay | Unexpected shift sum before input | Image / script / font transfer bytes |
| --- | --- | --- | --- | --- |
| 390×844 | 312 / 320 ms | 3.9 ms | 0.0000 | 553,026 / 2,759,029 / 87,492 |
| 1280×800 | 244 / 252 ms | 3.8 ms | 0.0000 | 1,245,540 / 2,759,029 / 87,492 |

Local observations only. Chrome fetched three and seven gallery images respectively. First input delay and early shift sums cannot establish INP or full CLS. Targets remain LCP ≤2.5 s, CLS ≤0.1 and responsive interactions around 200 ms.

Later Chrome direct visits gave 420/460 ms FCP/LCP on phone and 400/408, 448/448 and 376/376 ms on laptop with the same byte totals and 0.0000 early shift sum. A mixed resize/navigation run reported 0.8988 on laptop and another earlier sample 0.8824. These are accumulated pre-input sums, not CLS. Direct repeat loads did not reproduce this. The loading state now reserves the viewport below the header. Later resize checks below did not reproduce those large sums. The original cause remains uncertain.

**Pass** — baseline intake, lint, typecheck and 11 tests. Final disconnected run used `source .studio-local/phase8/run` for process-only placeholders, then `npm run intake`, `npm run lint`, `npm run typecheck`, `npm test` (23 passed, zero skipped), `./node_modules/.bin/prisma validate` and `npm run review` (includes `npm run build` via Webpack and `STUDIO_SNAPSHOTS=1 node --test tests/collection.test.mjs`). Focused reruns used `node --test tests/phase8.test.mjs` and `node --test tests/collection.test.mjs`. See `last.log` for the gallery return rerun and `resumed.log` for the full disconnected suite after the login changes. The viewer retests repeat lint, typecheck, tests and review with logs in `focus.log` and `focus-final.log`. Git checks used `git diff --check`, `git status --short` and `git ls-files --others --exclude-standard`.

Earlier disconnected logs include `.studio-local/phase8/hydrate-retest.log` (12 focused passes), `pre-anchor.log` and `verified.log` (23 passes, zero failures or skips, Prisma validation, Webpack build and one separate passing offline proof test). The subsequent full run in `resume-final.log` includes the same-page handler. All 32 original checksums matched on the last comparison.

## Final browser pass

- **Pass · Chrome preferences.** At 885×689, emulated dark and light preferences both retained sapphire text on ivory with no horizontal overflow. With reduced motion enabled before reload, the heading, dialog and painting had no CSS animation. Escape closed the dialog, returned focus to Enlarge and released the scroll lock. Both overrides were restored.
- **Pass · repeat fixed sizes.** In the development preview at 390×844, FCP/LCP were 256/696 ms, first input delay was 3.9 ms and image/script/font transfers were 553,026/2,759,031/87,492 bytes. At 1280×800 these were 228/612 ms, 2,759,031 script bytes, 1,481,910 image bytes and 87,492 font bytes. Both pre-input shift sums were zero. Resizing from 390 to 1280 while the lead was loading yielded 256/292 ms and zero shift. A mixed orientation run gave 308/600 ms and zero shift. Another cold development start took 2,734 ms to first byte and 3,200 ms to first paint.
- **Fail against lab target · 6C, P1.** At 885×689 on the development preview, disable the cache, select Chrome Slow 4G and reload /#top. FCP and LCP vary with development compilation and JavaScript. LCP reached 8,100 ms, first input delay 8.8 ms, pre-input movement sum 0.1124, and image/script/font totals 839,926/3,298,566/203,640 bytes. An ordinary reload at this size also recorded 0.1089. The viewer worked and the header and painting remained within the viewport. These measurements cannot establish field performance.

### Fixes and exact retests

| Task and result | Reproduction and findings | Change and retest |
| --- | --- | --- |
| 6C · P1 · Pass for caption stability | Reload /#top at 885×689 without cache. The sale label moved from the title row to a second line as the local fonts arrived. One shift contributed 0.1095. | Reserve a separate line for narrow captions above 500 px viewport height. The unthrottled repeat gave 580/664 ms FCP/LCP and 0.0000 early movement. The painting frame remained 447.84 px high before and after decoding. The Slow 4G repeat gave 0.0029. |
| 6C · P1 · Fail for cold LCP | Repeat at 885×689 with Slow 4G and disabled cache. Target ≤2.5 s. The original lead request ran from 768 to 8,079 ms. | Lowered offscreen image priority and added a markup assertion. On repeat, the lead request ran from 732 to 8,016 ms with FCP/LCP 1,812/8,048 ms, first input delay 10.1 ms and 3,299,611 script bytes. The change did not materially improve this development result. The eager lead remains high priority. Measure production assets separately before further compression of artwork. |
| 5A / 5G · Pass | Block only the local Cranes thumbnail in Chrome Network, then reload. | Image unavailable and Retry appeared. Retrying while blocked retained the fallback and restored focus to Enlarge. Removing the rule and retrying decoded the 661 px wide thumbnail without navigation. |
| 5D / 5G · P1 · Pass | At 885×689 submit a completed synthetic commission offline. The draft survived but focus landed on the body after failure and again after success. | Move focus after React commits the feedback. Repeat offline submission and reconnect. Focus landed on the alert, the original idea remained, and retry reached the focused thank-you paragraph. No external messages were sent. |
| 3C / 5C · Pass in emulation | Use the Pixel 9 profile at 412×924 with 4× CPU slowdown. Open, advance, zoom, rotate to 924×412 and close. Switch to iPhone 16 at 393×852, reopen and navigate both ways. | Zero horizontal overflow, scroll unlocked and Enlarge regained focus. The Performance panel showed 0.68 s LCP, 0 CLS and 176 ms INP during the Pixel session. One iPhone profile pointer command timed out. The native accessibility controls worked on repeat. A click directed at the background during modal exit did not navigate. After the dialog closed, Commissions opened correctly. |

**Final visual pass.** After the last CSS and form edits, Chrome screenshots at 390×844 and 1280×800 were inspected in session. The ten required sizes and twelve boundary widths all showed the complete opening action and caption without horizontal overflow. At 320×568 the caption ended at y492 and the action at y553. At 844×390 these were y369 and y311. Static before and after proofs remain in the directories listed above. Browser screenshot export to the project was unavailable.

**Cleanup and final automation.** Removed the temporary request rule. Restored normal caching, CPU and network speed, device mode, media preferences and viewport. Closed DevTools and left the local gallery open. The last run repeated the commands in Measurements and checks after the caption, image priority, diagnostics and focus changes. See `.studio-local/phase8/caption-focus.log`. All 23 tests passed with zero failures or skips. The schema validated, Webpack compiled and the separate offline proof passed. All 32 checksums matched and `git diff --check` passed. HEAD remains `7374f67`.

**Outstanding evidence.** Keep 1D open for the missing original live editor and screenshot archive. For 5C, repeat the viewer and detail journey on real Android and iPhone touchscreens, including rotation and the enquiry keyboard. Check announcements with a screen reader. For 6C, compare the 885×689 development sample with a disposable production build using the same network profile. Do not use the configured backend for that test.
