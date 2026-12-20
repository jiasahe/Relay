# Relay Winter (Hackstead: Winterfest)

**Branch:** `winterfest`, created 20 Dec 2026 from `accessed-education` (commit 472161f). The original Relay is on `main` and the Education work is on `accessed-education`; neither was changed. The Winter edition was built on 20 Dec 2026 by an AI assistant (Claude Opus 5.5, Anthropic) at the participant's direction. **Everything is a simulation:** one synthetic storm in the fictional town of Riverbend. It is not connected to any emergency service or dispatch system.

## Devpost description
In a winter storm, the donations usually exist. The problem is getting blankets, water and power banks from a depot to the people who need them, across closed roads, with few drivers and short windows. Emergency dashboards show where things are. **Relay Winter calculates whether they can actually reach people.**

- **Storm command center:** households asking for help, unmet requests, depot stock, warming-center places, driver trips, planned handoffs and active disruptions. All of it is computed from the live plan.
- **Winter Pulse:** each intervention or stress test is applied to a copy of the storm, and Relay's real allocator runs again. Options: add a van driver, open a warming center, add 15 blankets, close the Harbor bridge, lose the 4×4. Each card shows the change in items delivered and households served, and a reason:
  - "Add 15 blankets" helps nobody, because the blankets were never the barrier. Transport was.
- **Disruption recovery:** confirm the plan, then cancel a driver. Relay's existing `replan()` keeps confirmed handoffs that are unaffected, reroutes what it can, and lists the households it can't help instead of pretending.
- **Requests in English or Spanish:** "No tenemos calefacción. Necesitamos 2 cobijas y agua" becomes a household with structured needs, and the plan recalculates.
- **Storm map:** Relay's existing interactive map shows the centers, depots, households, drivers and routes, with a simulated closure overlay. Select a route to see its delivery chain.

## Results the engine computes for the scenario (not hand-entered)
Baseline: 5 of 10 households fully served, 11 of 24 items delivered, and 13 items blocked by transport.

| Option | Items delivered | Households served |
|---|---|---|
| Add van driver | +7 | 5 → 6 |
| Open Eastside warming center | +1 | 5 → 5 |
| Add 15 blankets | 0 | 5 → 5 |
| Harbor bridge closed (stress) | 0 | 5 → 4 |
| Lose the 4×4 (stress) | −6 | 5 → 3 |

After adding the driver and confirming all 13 handoffs, Volunteer A cancels. Result: 6 unchanged, 7 rerouted to Volunteer C, and 3 households unresolved (W-04, W-05, W-09).

## Three-minute storyboard
1. **0:00–0:20** Open the command center (`#/winter`). Read the simulation banner: "The donations exist. Can they reach people tonight?" 5 of 10 households are not fully served.
2. **0:20–0:50** Households panel: show the households that are stuck. Each line names the constraint, such as "Available, but nobody can move it."
3. **0:50–1:40** Winter Pulse. Point out that blankets give 0 and explain why. The driver gives +7 items and +1 household. Run both stress tests. Apply the driver: the KPIs and households update.
4. **1:40–2:20** Disruption recovery. Confirm all 13 handoffs, then cancel Volunteer A: 6 unchanged, 7 rerouted, 3 unresolved, shown honestly.
5. **2:20–2:45** Switch to ES and submit the sample Spanish request. A new household appears and the plan recalculates.
6. **2:45–3:00** Storm map: open a route chain and show the closure overlay.

## New in this edition vs pre-existing Relay
**New:**
- `src/ui/pages/Winter.tsx`
- `src/data/winter.ts` (the synthetic storm plus 5 trials)
- `src/ui/i18n-winter.ts` (EN/ES strings)
- Scoped `.win` CSS
- Catalog kinds: water case, power bank, warming-center place
- Two lexicon entries in the request reader (power bank, drinking water)
- Optional `community` / `result` / `closed` / `embedded` props on `MapPage`
- One e2e test, and axe scans of `#/winter` and `#/education`

**Pre-existing and reused:** the allocator (`plan`), the counterfactual engine (`experiment`), `replan`/`applyDisruption`/`diffPlans`, the rules reader with privacy redaction, the interactive map, i18n and the design system.

## Testing (20 Dec 2026)
- `tsc`: pass.
- Vitest: 110/110.
- `npm run build`: success.
- Playwright desktop suite: 51 passed, 1 skipped.
- Winter and axe tests on desktop and mobile: 48 passed, including no serious axe violations on `#/winter` and `#/education`.
- Browser check: no horizontal overflow at 360 px.
- Screenshots: `docs/screenshots/30–33-winter-*`.

## Limitations
- One hand-built scenario. The 10 households and 2 drivers are synthetic, and the storm day is a single Saturday.
- A road closure is modelled as a detour (Harbor is effectively about 6 km farther away). Roads are not modelled as graph edges.
- The request reader is rule-based. "We need 2 blankets, drinking water" assigns the 2 to water as well. Requests added in the page are kept in memory only, not saved.
- A driver who cancels is replaced only by drivers already in the scenario. Relay does not contact anyone.
- Offline access to Winter has not been verified, so it is not claimed.
- The full mobile suite was not rerun; only the Winter and axe tests ran on mobile.

## Static ZIP for a separate deployment (20 Dec 2026)
`release/relay-winter-static.zip` (git-ignored) holds the static site: 29 files, `index.html` at the root, relative paths, hash routes, so no rewrite rules are needed. Rebuild it with:

```bash
VITE_START_ROUTE=winter npm run build && (cd dist && zip -qrX ../release/relay-winter-static.zip . -x ".DS_Store")
```

`VITE_START_ROUTE=winter` only makes a URL with no route open on `#/winter`; a normal `npm run build` is unchanged. The site has no server: `/api/health` returns 404 on a static host, so the app stays in demo mode with synthetic data in each visitor's browser. Verified by serving the extracted ZIP locally: the root opens on Winter, the Pulse driver gives 5 → 4 not fully served, recovery gives 6 kept / 7 rerouted / 3 unresolved, ES works, and the service worker registers. Deploy it as a **new** site so the original Relay site is not overwritten.
