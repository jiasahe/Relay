# Architecture

Relay is a single TypeScript codebase: a **pure engine** with no UI and no I/O, plus a **React UI** that calls it. There is no server. Everything runs in the browser and is stored in `localStorage` on that device. This was chosen for a reliable hackathon demo, with offline support and no secrets. It is also the main limitation (see "What a real deployment needs").

```
src/
  engine/            pure functions, unit-tested in Node; no React, no DOM
    types.ts         data model (Participant, Listing, TransportOffer, Goal/Need, Allocation, PlanResult…)
    catalog.ts       12 categories, ~30 resource functions, ~70 kinds with properties, volume, substitute fit
    compat.ts        hard constraints + soft score + structured reasons
    flow.ts          min-cost flow (successive shortest paths, SPFA)
    transport.ts     volunteer trip booking: capacity, range, trip limits, shared free hour, consolidation
    allocate.ts      plan(): Relay + FCFS / nearest / manual baselines, policies, locking
    analytics.ts     metrics (coverage, Jain fairness, min coverage…), unmet demand, idle supply
    replan.ts        disruptions, diff between plans, stable vs from-scratch replanning
    bottleneck.ts    candidate interventions, each evaluated by re-running plan()
    extract.ts       request text (en/es) → structured needs; private-detail redaction; keyword baseline
    validate.ts      listing/goal validation, prohibited items, duplicates, stale listings
    adapters/adaption.ts   optional remote extractor (NOT connected) with strict validation + rules fallback
  data/seed.ts       deterministic synthetic community "Riverbend" (seeded PRNG)
  ui/                React 19, hash router, no UI framework
    store.tsx        app state, reducer, persistence, plan memo, disrupt()
    i18n.ts          English + Spanish dictionaries, formatters
    pages/*.tsx      one file per screen
    ChainGraph.tsx   donor → driver → recipient graph (SVG, keyboard-focusable)
public/sw.js         service worker for offline use
```

## Data flow

1. The state holds the community (listings, transport, goals), the **locked** allocations (anything reserved or later), approvals, history, messages, reports, events and settings.
2. `computePlan(state)` calls `plan(community, { policy, locked, previous })` on every change, memoised. **The plan is never stored.** Only locked agreements are stored, and every proposal is recomputed. A proposal therefore can never silently become "confirmed".
3. When a user reserves something, its snapshot moves into `locked`. Later states (confirmed → collected → delivered → completed) update the snapshot.
4. A disruption (a driver cancels, an item is withdrawn) runs `replan()`. Locked allocations are kept, re-routed or marked broken. A `PlanDiff` is written as an event, and affected people get a system message.

## The allocation engine

### Compatibility: hard constraints first (`compat.ts`)

`checkMatch(listing, need)` returns either a **blocker** with a reason or a **match** with a score and reasons. The checks run in order:

1. Same *function*. A tablet and a laptop both serve "computer for school"; a microscope doesn't.
2. Exact kind, or an allowed substitute. The requester can decline a kind or insist on an exact match.
3. Required properties: home use, works offline, keyboard, to keep (not a loan), magnification. Attributes must be equal: size, grade, language, connector, diet.
4. Donor restrictions: organisations only, or schools only.
5. Logistics:
   - For services: a shared availability window, distance, or remote-capable.
   - For goods: the donor delivers within range, **or** the requester can pick up, **or** at least one volunteer could in principle carry it.

Only then is a soft score computed:

`0.45·fit + 0.15·preferences + 0.1·condition + 0.2·e^(−km/15) + 0.1·text similarity`

Text similarity is capped at 10% of the score. **An incompatible item never scores, however similar its description.** There is a test for exactly this.

### Allocation as min-cost flow (`allocate.ts`, `flow.ts`)

- The graph is: source → listing (capacity = remaining quantity) → need (one arc per compatible pair, cost = −score·weights) → sink.
- Each need's sink arcs are **concave segments**:
  - the first unit gets a large coverage bonus;
  - units up to half the quantity get half the bonus;
  - the rest get the base value.
- Maximising value therefore spreads scarce items across requests before completing any single one. This is how fairness enters, and the weights are visible in the Allocation lab.
- Costs are integers (×1000). Successive shortest paths stop when no negative-cost path remains, so this is a max-value flow, not a max flow.
- Optimality is checked against brute force in the tests.

**Repair loop.** Flow doesn't know about vehicles, so after each solve:

1. **Transport booking** (`transport.ts`):
   - Items that need moving are packed onto volunteer trips. The trip key is driver | zone | goal, and a new trip is added only when capacity is exceeded.
   - A driver is used only within their range, trip limit and a free hour shared with donor and recipient. No double-booking.
   - Pairs that can't be carried get their capacity reduced.
2. **Dependencies:** if a need depends on another that got nothing, its demand is capped to 0, so slides are not sent without microscopes.
3. Re-solve, up to 10 iterations (3 on the seed).

**Baselines** (`fcfs`, `nearest`, `manual`) are greedy over requests in posting order. They use the same compatibility checks and transport pool, so the comparison isolates the allocation decision.

### Replanning (`replan.ts`)

- Locked allocations are fed back as fixed. Each is either kept (its listing still has stock and the route still works), re-routed (a new driver), or marked **broken** or **at risk**. Nothing locked is silently dropped.
- Previous *proposals* get a small stability bonus, so the new plan prefers them.
- BENCHMARKS.md shows that this bonus made almost no measurable difference. The lock is what actually protects agreements.

### Bottlenecks (`bottleneck.ts`)

Candidate interventions are built from the current shortages:
- a weekday van or car driver, or a Saturday van, at the central zone;
- more units of the most-missing kinds, with the attribute values that are actually missing;
- donors adding a Saturday window.

Each is applied to a copy of the community and **re-planned with the real engine**. The results are ranked by requests completed, then requests helped, then units. Nothing is estimated.

### Request understanding (`extract.ts`)

This is a deterministic rule-based extractor (`rules-v1`) with en/es lexicons, number words, grades, people counts, negation, urgency and transport cues. It returns draft needs with confidence and evidence, plus clarifying questions.

**Redaction runs first:** addresses, IDs, phone numbers and emails, immigration status, health details. Only the cleaned text is stored. The user always reviews and edits the checklist before saving.

The Adaption adapter (`adapters/adaption.ts`) is an optional replacement that is **not connected**. It would send only the redacted text to a server-side proxy the participant controls. Its answer is validated strictly against the catalog, and on any failure it falls back to the rules. No API key is ever in the browser. See `docs/ADAPTION.md`.

## Privacy and safety decisions

- No immigration status, ID numbers or health details are asked for. If they are typed anyway, they are removed before storage. This is verified by an e2e test that inspects localStorage.
- Locations are **zones** (neighbourhoods), never street addresses. Distances are between zone centres.
- The original request text is visible only to the requester, the coordinator, and the donors or drivers on an agreed (reserved or later) match. Share links (`?share=1`) hide it.
- Handoffs are confirmed with a 6-digit code derived from the allocation id. A wrong code is rejected. *This is a demo mechanism, not security*: anyone with the app state can compute the code. A real version needs server-issued, one-time codes.
- No payments, no real messaging, no external network calls. The only `fetch` is in the unconnected Adaption adapter.
- Prohibited items (weapons, medication, alcohol, etc.) are blocked at listing validation.
- The legal and government referral feature from the brief was **not built**, deliberately. Without verified, dated sources it would risk giving fabricated guidance.

## What a real deployment needs (not built)

- A server and database with authentication. Today it is one device: two people cannot actually coordinate. This is the biggest gap.
- Real notifications (SMS/email), real identity and organisation verification, and abuse handling beyond the local moderation queue.
- Server-side planning with a faster solver for large communities (see the scaling benchmark).
- Proper geocoding, with privacy-preserving distance, instead of fixed zones.
- An audit log, data export and deletion per person, and a legal review of data handling.
