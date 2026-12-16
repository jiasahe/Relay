# Test results

These are actual results from runs on 16 Dec 2026, around 09:00 EST, on macOS with Node 24, Chromium 1255 (Playwright 1.65.2) and Vitest 5. Re-run them yourself; don't trust this file blindly.

```bash
npm run typecheck   # tsc --noEmit (strict, noUncheckedIndexedAccess)
npm test            # Vitest: engine (node) + ui (jsdom)
npm run test:e2e    # Playwright on the production build, desktop 1440×900 + Pixel 5
npm run bench       # benchmarks + extraction evaluation (see BENCHMARKS.md)
```

## Summary

| Suite | Result |
|---|---|
| TypeScript strict typecheck | **pass**, 0 errors |
| Vitest, engine (34 tests) | **34 / 34 pass** |
| Vitest, UI (20 tests) | **20 / 20 pass** |
| Playwright e2e | **50 pass, 0 fail**. 2 are skipped by design: the keyboard test is desktop-only and the overflow test mobile-only. The 16 screenshot captures run only with `SHOTS=1`. |
| axe-core accessibility (WCAG 2 A/AA, serious and critical only) | **0 violations** on 8 pages × 2 viewports |

Machine-readable results: `bench/results/e2e.json`, `bench/results/benchmarks.json`, `bench/results/extraction-*.json`.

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
- axe-core on 8 pages.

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

## Not tested / known gaps
- No screen-reader testing with real assistive technology (VoiceOver, NVDA). Only axe rules and keyboard checks.
- Not tested in Safari or Firefox, and not on real phones (only emulated Pixel 5).
- There is no server, so no multi-user concurrency. Data lives in one browser's localStorage. Two people cannot actually coordinate yet.
- No load testing beyond the scaling benchmark (808 listings in 1.9 s).
- The extraction test set is small (22) and was written by the same author as the rules. See BENCHMARKS.md.
