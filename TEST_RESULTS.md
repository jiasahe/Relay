# Test results

These are actual results from runs on 16 Dec 2026, final run around 20:10 EST, on macOS with Node 24, Chromium 1255 (Playwright 1.65.2) and Vitest 5. Re-run them yourself; don't trust this file blindly.

```bash
npm run typecheck   # tsc --noEmit (strict, noUncheckedIndexedAccess)
npm test            # Vitest: engine (node) + server (node, real SQLite in a temp dir) + ui (jsdom)
npm run test:e2e    # Playwright: production build on desktop 1440×900 + Pixel 5, plus a live server project
npm run bench       # benchmarks + extraction evaluation (see BENCHMARKS.md)
```

## Summary

| Suite | Result |
|---|---|
| TypeScript strict typecheck | **pass**, 0 errors. No linter is configured. |
| Vitest, engine (66 tests) | **66 / 66 pass** |
| Vitest, server (24 tests) | **24 / 24 pass** |
| Vitest, UI (20 tests) | **20 / 20 pass** |
| Playwright e2e (desktop + mobile + live) | **108 functional checks plus 42 screenshot captures passed.** Two platform-specific cases skipped by design (keyboard on mobile and phone overflow on desktop). |
| axe-core accessibility (WCAG 2 A/AA, serious and critical only) | **0 violations** on 20 pages × 2 viewports |

Machine-readable results: `bench/results/e2e.json`, `bench/results/benchmarks.json`, `bench/results/extraction-*.json`.

## Pulse release checks

The final production run used `npm run build`, `npm test`, then `RELAY_PREVIEW=1 SHOTS=1 RELAY_WEBKIT=<Playwright WebKit executable> npx playwright test --workers=5`. The preview was already serving dist on 4180. For a fresh run without an active preview, omit RELAY_PREVIEW.

Pulse tests check per-request reconciliation, the combined homework-club result, source immutability, reservation retention, the guided controls, graph selection, Copilot, batch costs, reset, and clearing stale volunteer previews. A new navigation entry pushed Allocation lab below the visible mobile menu in the first run. The menu now uses two columns on phones and the original viewport assertion passes.

## Evening verification

The production build passed. Vite flagged the 588 kB main JavaScript chunk (about 185 kB gzip). Vitest emitted jsdom scroll warnings. Browser checks covered actual scrolling. The first run exposed a stale Spanish headline assertion. A subsequent run caught search blur remounting Discover links during clicks. Both were fixed before the final run.

- Chromium and WebKit shared the six live tests, including a confirmed, code-verified handoff. SQLite used an isolated in-memory database for browser tests. Reloading a client is different from restarting a server.
- The synthetic camera test used a generated video stream for preview, capture, retake and release. File upload tests covered corrupt data, conversion to JPEG and removal. Hardware, OS permission dialogs and speech recognition remain unverified.
- Discover keyboard suggestions, list and grid modes, proposed coverage and links to Give were exercised. Map checks covered zoom, clustering, reset, pointer pan and actual route hits. Community checks covered driver and listing loss.
- A separate local navigation sweep visited all 19 More menu destinations on the Pulse build in English and Spanish at widths 360, 768, 1024 and 1440. An earlier pass found overflow in Spanish Settings. The repeat after the fix showed no page overflow, header overrun, missing page heading or unexpected vertical scroll. These visits are separate from the Playwright count.
- The suite does not exercise every visible control or every combination of permissions and data.

To repeat the cross-engine run with installed Playwright browsers, set `RELAY_WEBKIT` to the Playwright WebKit executable. With that variable unset, both accounts use isolated Chromium contexts.

```bash
npx playwright install chromium webkit
RELAY_WEBKIT="$(node -p "require('playwright').webkit.executablePath()")" SHOTS=1 npx playwright test --workers=5
```

## What the tests check

### Engine (`tests/engine/`)
- **Hard constraints beat text similarity:**
  - A stereo microscope is rejected for a 400× need, even when its description says "great for biology class".
  - Library computer access is not accepted when the computer is needed at home.
  - A loan does not satisfy a need for something to keep.
  - Sizes must match.
  - Declined substitutes and exact-only requests are respected.
  - Donor restrictions such as "schools only" are respected.
  - Schedules with no overlap are rejected.
- **Allocation:**
  - Empty inventory, and partial fills with reasons.
  - Scarce supply is shared (2/2) where FCFS gives 4/0.
  - The "most items moved" policy is allowed to be unfair, which makes the policy visibly matter.
  - Dependent items are held back when their dependency can't be met.
  - A volunteer is booked only when needed, and a transport shortage is reported otherwise.
  - Vehicle capacity and no double-booking.
  - Allocations start as *proposed* only, and substitutes need approval.
  - Determinism.
- **Invariants on the full demo community for all four methods:**
  - no over-allocation of any listing;
  - no need over-filled;
  - every allocation passes the compatibility check;
  - every volunteer trip within capacity, range, trip limit and a shared free hour.
- **Replanning:**
  - When a driver cancels, confirmed items are kept and re-routed.
  - A withdrawn item is marked broken and a replacement is found.
  - An item is flagged at risk when no driver remains.
- **Bottlenecks:** the "missing driver" intervention is found and its effect is measured by re-running the allocator.
- **Min-cost flow optimality:** the result matches brute force on 40 random small assignment problems.
- **Extraction and validation:**
  - Spanish request parsing.
  - Removal of addresses, IDs and immigration or health details.
  - Negation ("a cot won't work").
  - Clarifying questions.
  - Beats the keyword baseline on the held-out set.
  - Listing and goal validation, prohibited items, duplicates and stale listings.

- **Objectives:** Pareto dominance and front, normalised weighted scores, and that the chosen plan is on the front. The urgent weighting really raises urgent coverage.
- **Drives:** progress never exceeds need, "agreed" counts only reserved-or-later handoffs, drive pledges don't change the 29 original requests, and what-ifs are positive and limited to the drive.
- **Map and forecasts:** positions are approximate and deterministic, filters work, households are unnamed, and the backtest uses a true holdout.
- **Business:** savings = quantity × the business's own per-unit cost; "realized" counts only completed handoffs; the CSV header says the records are not tax receipts; households are unnamed.
- **Adaption adapter (no network):** only redacted text is sent; it falls back to rules on error, timeout or a malformed answer; unknown ids and absurd quantities are dropped.

### Server (`tests/server/`)
- Sign-up and login: bad passwords and duplicate emails are rejected, login is rate-limited, every mutation needs the CSRF header, and the first account administers the community. Cookie flags are not asserted by a test.
- **Cross-user permissions:**
  - one person cannot act as another, or as an organisation they don't belong to;
  - viewers cannot edit;
  - only the right party can move each handoff step.
- **Conflicting reservations:** two simultaneous reservations of the last unit give one success and one 409.
- Per-viewer views: request text, members, notifications and business cost inputs are hidden from others.
- Each handoff step belongs to the right person. Delivery needs the recipient's one-time code, and the code locks after 5 wrong tries, even against the right code. Share links show no names or private words.
- Inventory cannot drop below what is already promised. Messages are visible only to the people in the exchange. Coordinators moderate. Everything survives a restart.
- Business settings are admin-only, use integer cents, and validate sites. Malformed business or policy input gives 400, never a server error, and the policy accepts only known fields.
- **Names:** a person asking for help appears to outsiders as a stable pseudonym; they and coordinators see the real name.
- A forged `X-Forwarded-For` header does not get around the login limit.

### UI (`tests/ui/`)
- Every `t('…')` key used in the UI exists in **both** English and Spanish. The dictionaries have identical key sets and matching `{placeholders}`.
- Every route renders without crashing. Switching to Spanish sets `<html lang="es">`.
- The listing assistant suggests the correct kind, quantity, condition, size and delivery. The CSV parser handles quotes, and each row is validated.

### End to end (`e2e/relay.spec.ts`, desktop and mobile)
- **Scenario A:** a family's request gives 9 of 9 needs matched. Reserving all works, and the substitute waits for a decision.
- **Scenario B:** lab equipment comes from 2 or more donors, and no stereo microscope is used.
- **Scenario C:** donated business furniture moves via a booked volunteer driver.
- **Scenario D:** the allocation lab shows the least-served school at 17% for Relay.
- **Scenario E:** a driver cancels. "What changed and why" appears, confirmed items stay confirmed, and nothing reverts to proposed.
- **Scenario F:** the dashboard names "One more van driver, weekday daytime" with +2 complete requests.
- **Full handoff:**
  - reserve → donor confirms → collected → a wrong code is rejected → the right code is accepted → complete;
  - the Impact page counts it.
- "Driver can't make it" inside a plan triggers a live replan and a logged event.
- **Request flow:**
  - Text containing "undocumented" and a street address gives a warning naming *immigration status*.
  - The plan is created.
  - **localStorage contains neither the word nor the address.**
- **Give flow:** validation errors, assisted fill (kind and size) and publishing.
- CSV import: 4 valid rows and 1 invalid row, then the 4 are imported.
- Discover → report → moderation queue → remove.
- **Allocation lab:** policy switch and disruption test, and the "Who got the scarce items?" table.
- Spanish persists across reload.
- Keyboard: the skip link and graph nodes work with Enter.
- Mobile: no horizontal overflow on 7 pages, compared against the device width, and the bottom navigation and More menu work.
- **Offline:** after one visit, reloading with the network off still loads the app and shows the offline notice.
- axe-core on 20 pages: the original 8, plus drives, a drive page, map, insights, compare objectives, business, passport, volunteer, item detail, plans and both Pulse workspaces.
- **Drives:** a winter-drive pledge raises "if every match is confirmed".
- **Business:** cost inputs change the savings estimate, and the records page says they are not tax receipts.

### Live server (`e2e/live.spec.ts`, real server on port 4182)
- Two accounts in two browsers:
  - one reserves, and the other's view updates by push;
  - the handoff code is visible only to the requester;
  - the server checks the code.
- Organisation acting and permissions.
- A reload keeps the session and the data.
- A share link opens signed-out and shows no names; a forged token says the link is not valid; the item passport shows the handoff chain.

## Bugs the tests found (and the fixes)

| Found by | Bug | Fix |
|---|---|---|
| e2e "Spanish persists" | A change made less than 150 ms before a reload was lost (debounced save). | Save is flushed on `pagehide`. |
| e2e keyboard | On first load focus went to `<main>`, so Tab skipped the skip link. | Focus moves only on route *changes*. |
| e2e mobile More menu | The menu was positioned inside the sticky header because `backdrop-filter` creates a containing block, so it rendered off-screen. | Removed `backdrop-filter`. |
| e2e mobile allocation lab | The grid column's min-content forced the page to 534 px on a 375 px phone. Chrome zoomed out, which hid it from the first overflow test. | `minmax(0, 1fr)`, horizontally scrollable tables; the overflow test now compares against `screen.width`. |
| axe | The scrollable tables were not keyboard-focusable. | `tabIndex=0`, `role=region`, and labels. |
| Browser check | Spanish street addresses ("Calle Las Flores 221, apto 3") were only partly removed. | Added a Spanish address pattern and a unit suffix. |
| Browser check | The default request title was the first sentence of the person's own words, which could be private. | The title is built from the extracted needs instead. |
| Writing the docs | The button said "random cancellations", but the code cancels each driver in turn. | The label now says what it does. |
| e2e live | The service worker could cache private `/api` responses, and a stale view could overwrite a newer one. | `/api/*` is never cached, and the stale-view race was fixed. |
| e2e live | A fully-used listing disappeared from Discover, so its passport was unreachable from there. | The passport opens by id from the plan and the business stock. |
| Security review | `X-Forwarded-For` was trusted from any client, so rotating it bypassed the login limit. | Trusted only with `RELAY_TRUST_PROXY=1`; per-account limit added. |
| Security review | Household names reached every signed-in browser in the API data; only the pages hid them. | The server sends pseudonyms. |
| e2e mobile | The business tab strip grew wider than the phone (inline-flex in a scroll container), so one tab covered another. | `display: flex; max-width: 100%` with horizontal scroll. |
| Browser check | The drive what-if default (coats without a size) never matched anything, so it showed 0. | The default is laptops ×3, with a note that added items have no size. |
| Browser check | The trade-offs chart clipped labels at the right edge. | Labels on the right half anchor at their end. |

## Not tested / known gaps
- No screen-reader testing with real assistive technology (VoiceOver, NVDA). Only axe rules and keyboard checks.
- Not tested in Safari or Firefox, and not on real phones (only emulated Pixel 5).
- The live server is tested with a few concurrent accounts only. No load test, and no external security review.
- No load testing of the planner beyond the scaling benchmark (808 listings in about 1.11 s).
- Adaption: only the offline glue is tested. The remote path has never been called.
- While adding lazy page loading, one full e2e run had 3 failures while the machine was slow (2.0 min instead of 1.1). The next 3 runs passed 78/78. The failing tests weren't captured, so there may be a timing-sensitive test.
- The extraction test set is small (22) and was written by the same author as the rules. See BENCHMARKS.md.
