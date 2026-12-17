# Architecture

Relay is one TypeScript codebase in three layers:
- a **pure engine** with no UI and no I/O;
- a **shared state reducer** that runs both in the browser and on the server;
- a **React UI**.

It runs in two modes:

- **Demo** (default): everything runs in the browser, and state is kept in `localStorage`. The synthetic town of Riverbend is preloaded. Switch between personas with **Viewing as**. It works offline.
- **Live**: a Node server (`server/`) holds accounts, sessions and the shared state in SQLite. Every action is checked on the server, then pushed to every open browser by Server-Sent Events. Each person receives a view filtered to what they may see.

```mermaid
flowchart LR
  subgraph Browser
    UI[React pages] --> Store[store.tsx]
    Store -->|demo| Reducer1[shared/state.ts reducer]
    Store -->|plan memo| Engine1[engine: plan, objectives, map, campaign...]
  end
  subgraph Server["Node server (live mode)"]
    API[app.ts /api/*] --> Auth[auth.ts scrypt + sessions]
    API --> Actions[actions.ts validate + permissions]
    Actions --> Reducer2[shared/state.ts reducer]
    Reducer2 --> DB[(SQLite db.ts)]
    API --> View[per-viewer view filter]
    API --> Proxy[extract-proxy.ts → Adaption, optional]
  end
  Store -->|live: POST /api/action, X-Relay-Client| API
  View -->|SSE version push + GET /api/state| Store
```

```mermaid
stateDiagram-v2
  [*] --> proposed: planner suggests (never stored, recomputed)
  proposed --> reserved: requester or donor accepts
  reserved --> confirmed: donor confirms (server issues one-time handoff code)
  confirmed --> collected: driver or requester picks up
  collected --> delivered: handoff code checked by server
  delivered --> completed: requester confirms
  reserved --> broken: cancellation (replan keeps or re-routes)
  confirmed --> broken
```

```
src/
  engine/            pure functions, unit-tested in Node; no React, no DOM
    types.ts         data model (Participant, Listing, TransportOffer, Goal/Need, Allocation, Campaign…)
    catalog.ts       categories, ~30 resource functions, ~70 kinds with properties, volume, substitute fit
    compat.ts        hard constraints + soft score + structured reasons
    flow.ts          min-cost flow (successive shortest paths, SPFA)
    transport.ts     volunteer trip booking: capacity, range, trip limits, shared free hour, consolidation
    allocate.ts      plan(): Relay + FCFS / nearest / manual baselines, policies, locking
    analytics.ts     metrics (coverage, Jain fairness, min coverage…), unmet demand, idle supply
    replan.ts        disruptions, plan diff, stable vs from-scratch replanning
    bottleneck.ts    candidate interventions, each evaluated by re-running plan()
    objectives.ts    7 objectives, candidate weightings, Pareto front, trade-off explanations
    campaign.ts      drive progress from the plan; drive-limited what-ifs
    mapdata.ts       map layers from the plan; approximate (zone) positions; filters
    forecast.ts      naive / 4-week / seasonal forecasts with a holdout backtest
    business.ts      business report: stock, pickups, savings from the business's own cost inputs, CSV records
    extract.ts       request text (en/es) → structured needs; redaction; keyword baseline
    validate.ts      listing/goal validation, prohibited items, duplicates, stale listings
    adapters/adaption.ts   remote extractor glue: strict validation + rules fallback (NOT connected)
  shared/state.ts    AppState, actions, reducer, stepAllowed(): who may move a handoff to each state
  data/              synthetic Riverbend seed, seasonal drives, business profiles, 104-week synthetic history
  ui/                React 19, hash router, no UI framework; i18n-*.ts dictionaries (en + es)
server/
  app.ts             HTTP API, static files, SSE, security headers, rate limits, per-viewer view
  actions.ts         server-side validation and permission checks for every action
  auth.ts            scrypt passwords, session tokens (SHA-256 stored), rate limiter
  db.ts              SQLite (node:sqlite): users, sessions, state docs, handoff codes, share tokens, audit
  extract-proxy.ts   optional Adaption chat-completions proxy (key stays on the server)
public/sw.js         service worker (never caches /api)
```

## Data flow

1. The state holds the community (listings, transport, goals, campaigns), the **locked** allocations (anything reserved or later), approvals, history, messages, reports, events and settings.
2. `plan(community, { policy, locked, previous })` runs on every change, memoised. **The plan is never stored.** Only locked agreements are stored, and every proposal is recomputed, so a proposal can never silently become "confirmed".
3. When someone reserves an item, its snapshot moves into `locked`. Later steps (confirmed → collected → delivered → completed) are allowed only to the right party (`stepAllowed`). In live mode this is enforced on the server.
4. A disruption (a driver cancels, an item is withdrawn) runs `replan()`. Locked allocations are kept, re-routed or marked broken. A `PlanDiff` is written as an event, and the affected people get a system message.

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

### Objectives and trade-offs (`objectives.ts`)
- **Seven measured objectives:** whole requests completed, households helped, items matched, urgent coverage, worst-off coverage, volunteer km, and changes to open proposals.
- **Candidates:**
  - named policy presets;
  - spread and essential weightings;
  - 14 seeded random weightings;
  - the FCFS and Nearest baselines.

  Each candidate runs the real planner with the same locks.
- **Ranking:** the Pareto front is computed exactly. The recommendation is the best point on the front under the user's weights, with min-max normalisation.
- **No universally fair policy is claimed.** The UI shows what each choice gains and costs, measured.

### Drives, map, forecasts, business
- **`campaign.ts`** reads drive progress straight from the plan: needed, proposed, agreed and done. The what-if for a drive runs `candidateInterventions` limited to that drive.
- **`mapdata.ts`** places markers at the zone centre plus a fixed offset (≤0.9 km) taken from the record id. Planned routes come from the plan's transport legs. Shortages are unmet needs.
- **`forecast.ts`** backtests three simple methods on a 16-week holdout and picks the best per item. It reports all three errors. The history it runs on is generated (`data/history.ts`) and labelled synthetic everywhere.
- **`business.ts`** reports savings only as quantities × the business's own cost inputs:
  - **estimated** = proposed + agreed;
  - **realized** = completed.

  The CSV records state that they are not tax receipts.

## Privacy and safety decisions

The full review is in [SECURITY.md](SECURITY.md). In short:
- No immigration status, ID numbers or health details are asked for.
- Request text is not stored unless the person opts in, and then it is redacted.
- Locations are zones, never addresses.
- Households are unnamed outside agreed handoffs.
- Handoff codes are one-time, issued by the server, and checked by the server (live mode). In demo mode the code is local and only for demonstration.
- Share links are random tokens and show no names.
- There is no legal, benefits or immigration guidance, deliberately: without verified, dated sources it would risk fabricated guidance.

## What a real deployment still needs (not built)

- Real notifications (SMS/email/push). Today they are in-app only.
- Identity and organisation verification beyond the coordinator's manual review.
- A faster or incremental solver for large communities (the full re-plan takes 1.8 s at 808 listings), and planning off the request path.
- A database with replication and backups. SQLite on one disk is fine for a pilot.
- Proper geocoding with privacy-preserving distance, instead of fixed zones.
- A legal review of data handling, and an external security review.

## Interactive planning

```mermaid
flowchart LR
  A[Study setup controls] --> B[Isolated synthetic household]
  C[Community intervention] --> D[Copy community and preserve locks]
  D --> E[Compute plan with previous proposals]
  B --> F[Allocator and transport repair]
  E --> F
  F --> G[Proposed routes and unmet reasons]
  G --> H[Study space and coverage]
  G --> I[Compare totals and handoff changes]
  J[Real reservation action] --> K[Server checks permissions and availability]
  K --> L[SQLite transaction]
  L --> M[Per-viewer refresh via SSE]
```

The study simulation never writes to demo or live inventory. Each of three unit needs has one dependency. Community previews run on the viewer's available data and never dispatch reservation actions. A driver cancellation can reroute a handoff without changing the number of matched units. The preview reports those reroutes separately. The withdrawal selector excludes listings with locked units.

Discover uses the active plan to identify listings with at least one proposed match in a request whose needs are all covered. Only locked quantities reduce inventory availability. The schematic map groups markers by neighbourhood at overview zoom. The street pattern and river are illustrative. Transport uses zone coordinates and shared time windows, with no street navigation or address lookup.

## Relay Pulse

```mermaid
flowchart TD
  A[Viewer community + policy + agreements + prior proposals] --> B[Control solve]
  B --> C[Candidate shifts, goods and pickup windows]
  C --> D[One solve per candidate]
  C --> E[One solve with all selected changes]
  F[Optional inventory batch] --> E
  D --> G[Compare by request and by unit]
  E --> G
  B --> G
  G --> H[Rank opportunities and show losses]
  G --> I[Inspect individual and combined handoffs]
```

`src/engine/pulse.ts` runs alternatives using the same plan options. It computes changes from a freshly solved control. Replanning may differ from a previously displayed proposal. The filter for combined effects selects requests now fully matched that were incomplete in the control and under every selected option tested alone. For three or more options this does not prove every option is necessary. The candidate list is bounded and heuristic. It cannot prove global optimality.

Copilot selects structured questions, ranks candidates and links to their computed projections. No remote model or free-form conversation is involved. The batch simulator uses a hypothetical contributor, four item kinds, one zone and average cost and floor area per matched unit. Every saved offer still goes through the normal publication flow.
