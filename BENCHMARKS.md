# Benchmarks

**Every number here comes from synthetic data.** The data is the seeded demo community, Riverbend, plus random variations of it. None of it is field data, and it says nothing about real-world outcomes.

Reproduce:

```bash
npm run bench
```

The command writes `bench/results/benchmarks.json`, `bench/results/extraction-test.json` and `bench/results/extraction-dev.json`. The figures below are from the run on 16 Dec 2026 (Node 24, Apple Silicon laptop).

The benchmark fixture excludes the seasonal overlay. A fresh interactive demo includes that overlay and starts with 36 requests and 475 units requested. Compare methods on the same fixture. The percentage in Community is weighted by units, while a plan card concerns one request. One large drive can raise the community percentage while an individual request has no matches.

## Methods compared

All four methods use the **same** compatibility checks (hard constraints), the same transport pool and the same data. Only the allocation decision differs.

| Method | What it does |
|---|---|
| **Relay** | Min-cost flow with concave per-need value. The first unit of a need is worth more, which spreads scarce items. It also has a transport repair loop and dependency caps. Policy weights are in `src/engine/allocate.ts` (`POLICIES`). |
| **FCFS** | Requests are served in the order they were posted. Each gets the best compatible item available. |
| **Nearest** | Like FCFS, but each need takes the *closest* compatible item. |
| **Manual** | A model of coordinating by hand: FCFS, but only items the donor delivers or the requester can pick up are used. No volunteer drivers are organised. |

"Manual" is a **model**, not a measurement of real coordinators.

## 1. Seed community (101 listings, 29 requests, 60 needs, 223 units, 15 drivers), balanced policy

| Metric | Relay | FCFS | Nearest | Manual |
|---|---|---|---|---|
| Units matched (of 223) | **129** | 127 | 127 | 105 |
| Needs fully met (of 60) | 36 | **37** | **37** | 28 |
| Requests that got anything (of 29) | **22** | 21 | 21 | 18 |
| Requests 100% complete | 13 | **14** | **14** | 10 |
| Requests left with nothing (servable ones) | **7** | 8 | 8 | 11 |
| Least-served request's coverage | **17%** | 0% | 0% | 0% |
| Jain fairness index (1 = equal) | **0.874** | 0.841 | 0.841 | 0.727 |
| Volunteer trips | 11 | 15 | 15 | 0 |
| Volunteer km | 109.4 | 169.3 | 155.5 | 0 |
| Run time (ms) | 26.5 | 7.4 | 7.9 | 6.7 |

**Where Relay does worse on the seed:**
- It completes **one fewer request** (13 vs 14) and fully meets one fewer need. This is the cost of the fairness policy. It spreads scarce items, such as giving laptops to three schools at 6/5/3 instead of FCFS's 12/2/0, so fewer requests reach 100%.
- It is about 3× slower, though still well under a second.
- The `urgent` and `volume` presets reach 14 complete. `volume` (no spreading bonus) reproduces FCFS's fairness, at Jain 0.841.

This is a real trade-off, not a bug. The Allocation lab page lets you move the sliders and watch it change.

| Policy preset | Units | Needs met | Complete | Helped | Min coverage | Jain |
|---|---|---|---|---|---|---|
| balanced (default) | 129 | 36 | 13 | 22 | 0.167 | 0.874 |
| urgent | 129 | 37 | 14 | 22 | 0.125 | 0.847 |
| volume | 129 | 37 | 14 | 21 | 0 | 0.841 |
| closest | 127 | 35 | 13 | 21 | 0 | 0.843 |

## 2. Thirty randomly varied communities

Each variation is built from the seed:
- about 25% of listings removed;
- quantities scaled ×0.5–1.5;
- about 30% of drivers removed;
- request order reshuffled.

Seeds 1000–1029, deterministic.

Counts show runs where Relay was **better / tied / worse**, followed by the means (Relay vs the other method).

| Metric | vs FCFS | vs Nearest | vs Manual |
|---|---|---|---|
| Units matched | 22 / 5 / **3** · 100.8 vs 98.6 | 20 / 6 / **4** · 100.8 vs 99.3 | 30 / 0 / 0 · 100.8 vs 79.3 |
| Needs fully met | 20 / 8 / **2** · 28.6 vs 27.7 | 10 / 16 / **4** · 28.6 vs 28.3 | 30 / 0 / 0 |
| Requests helped | 29 / 1 / 0 · 19.7 vs 17.2 | 28 / 2 / 0 · 19.7 vs 17.4 | 30 / 0 / 0 |
| Requests complete | 17 / 8 / **5** · 8.6 vs 8.0 | 9 / 15 / **6** · 8.6 vs 8.4 | 29 / 1 / 0 |
| Left with nothing (fewer is better) | 29 / 1 / 0 · 9.3 vs 11.8 | 28 / 2 / 0 · 9.3 vs 11.6 | 30 / 0 / 0 |
| Min coverage | 24 / 5 / **1** | 23 / 5 / **2** | 25 / 5 / 0 |
| Jain fairness | 29 / 0 / **1** · 0.83 vs 0.75 | 29 / 0 / **1** · 0.83 vs 0.76 | 30 / 0 / 0 |
| Volunteer km (fewer is better) | 27 / 0 / **3** · 117 vs 144 | 24 / 0 / **6** · 117 vs 139 | Manual uses none |
| Needs held back for a missing dependency | 4 / 26 / 0 | 4 / 26 / 0 | 8 / 22 / 0 |

![Relay vs baselines over 30 communities](docs/charts/relay-vs-baselines.svg)

The charts are generated from `bench/results/benchmarks.json` by `npx tsx scripts/charts.ts`.

How to read this honestly:
- Relay most reliably helps **more different requests** and leaves fewer with nothing (29/30 vs FCFS).
- On **completing whole requests** it beats Nearest in only 9 of 30 runs and loses in 6, so the gain there is small and inconsistent.
- In 3–6 runs it matches fewer units or uses more volunteer km than a simple baseline.
- The average gains over FCFS are modest: about +2 units, +2.5 requests helped and −2.5 requests left with nothing per run. **We do not claim a percentage improvement for real communities.**

## 3. Replanning after a driver cancels

The test cancelled every driver used in the plan, one at a time, across the seed and 10 variations: 60 cancellations in total.

| | Relay replan (keeps agreements, prefers old plan) | Replan from scratch |
|---|---|---|
| Mean allocations changed per cancellation | 2.40 | 2.43 |
| Mean units matched afterwards | 99.7 | 99.7 |
| Cancellations with fewer changes | 1 | 0 |
| Equal | 59 | 59 |

**Honest result: the "prefer the old plan" stability bonus made almost no measurable difference** (1 of 60 cases). In these communities a from-scratch solve already lands on nearly the same plan, so the bonus rarely matters.

What does matter is the hard guarantee. Reserved and confirmed handoffs are **locked** and kept or explicitly marked broken, never silently moved. That is enforced by tests in `tests/engine/engine.test.ts`, not measured here. Scenario E shows it: a confirmed bed delivery is moved to another driver and the family is told what changed.

## 4. Run time as the community grows (copies of the seed)

| Copies | Listings | Requests | Needs | Drivers | Plan time | Repair iterations |
|---|---|---|---|---|---|---|
| 1 | 101 | 29 | 60 | 15 | 6.4 ms | 3 |
| 2 | 202 | 58 | 120 | 30 | 32.4 ms | 4 |
| 4 | 404 | 116 | 240 | 60 | 182.2 ms | 7 |
| 8 | 808 | 232 | 480 | 120 | 1.11 s | 11 |

Run on 16 Dec 2026 (afternoon). An earlier run the same morning measured 28 ms / 404 ms / 1.23 s / 1.93 s. Timings vary with machine load, and small sizes vary most. Only the order of magnitude is meaningful.

![Planning time](docs/charts/planning-time.svg)

Growth is clearly super-linear. SPFA-based successive shortest paths is simple but not fast. It is fine for a neighbourhood or a town in the browser. A city-scale deployment would need a faster solver, for example network simplex or OR-Tools, running on a server. Listed in PERSONAL_TASKS.md.

## 5. Request understanding (text → checklist)

Datasets are in `data/extraction/`: `dev.jsonl` (20) and `test.jsonl` (22, held out). Both are **synthetic examples written for this project**, in English and Spanish, and labelled by hand. The rules were tuned on dev only, and the test set was not used for tuning.

| Test set (22) | Rules extractor (`rules-v1`) | Keyword baseline |
|---|---|---|
| Item precision | 97.2% | 87.2% |
| Item recall | 100% | 97.1% |
| Item F1 | **98.6%** | 91.9% |
| Quantity correct | 91.4% | 70.6% |
| Requirements correct (size, grade, home use…) | 100% | 0% |
| "Can pick up" correct | 100% | 81.8% |
| Private details removed (addresses, IDs, status…) | 100% | 0% |

The rules extractor still fails 4 test examples. These are recorded, not fixed, because fixing them would mean tuning on the test set:
- t01: kitchen kit quantity 2, expected 1;
- t10: textbooks quantity 1, expected 12;
- t13: English classes quantity 1, expected 8;
- t17: it added "beds" from the sentence "We already have beds".

**Caveat:** 22 examples written by the same author who wrote the rules is a weak test. Text from real users would almost certainly score lower. PERSONAL_TASKS.md asks the participant to write a new, independent test set.

## 6. Allocation objectives (no single winner)

`npm run bench` builds 16 candidate plans for each of 10 perturbed communities (seeds 3000–3009):
- 6 named weightings;
- 8 sampled weightings (fixed seed);
- FCFS and Nearest.

Each candidate is measured on 7 objectives. Source: `bench/results/benchmarks.json` → `objectives`.

- **The Pareto front is large: 10.9 of 16 candidates on average.** Most options are best at *something*, which is why the app shows trade-offs instead of a single "optimal" plan.
- **Balanced** (the default) is on the front in 8 of 10 communities. It tied for best on households helped (10/10), worst-off coverage (10/10) and items matched (9/10).
- **Urgent first** ties for best on urgent needs in 10/10 communities. On the seed community it does this by leaving one servable request with nothing: worst-off coverage falls from 17% to 0%.
- **Complete requests:** a sampled weighting (mix-5) and "urgent" did better than balanced. Relay's concave objective spreads help, so it does **not** maximise whole-request completion.
- **FCFS** is on the front in 1 of 10 communities. On the seed community it completes one more request than balanced, at the cost of more volunteer driving (169 vs 109 km) and more changes.
- **Caveat on "stability":** changes are counted against the current plan, which was itself made with balanced, so balanced wins that measure by construction.

## 7. Demand forecasting (synthetic history: read with care)

`src/data/history.ts` **generates** 104 weeks of history with seasonal shapes we wrote ourselves. The backtest covers the last 16 weeks and is shown on the Insights page. It compares three methods: naive (last week), the 4-week average, and seasonal (same week last year × recent level).

| Lowest backtest error | items (of 10) |
|---|---|
| naive | 3 |
| 4-week average | 6 |
| seasonal | 1 |

**The seasonal method mostly lost, even on data generated with seasonality built in.** The holdout falls in Sep–Dec, where demand drifts week to week. Relay picks the best method per item and shows all three errors. None of this is evidence about real demand.

## 8. Drives (campaign progress)

Campaign progress is computed from the plan and tested:
- matched units never exceed needed units;
- "agreed" counts only reserved-or-later handoffs;
- adding the demo drives leaves the original 29 requests' outcomes unchanged, because drive pledges are campaign-only.

What-ifs re-run the full planner. On the seed community, the meal-kit drive gains +16 items from one more weekday volunteer driver: 31 kits are available, but nobody can move them.

## Pulse combined interventions

This experiment uses the interactive seasonal community, a fresh balanced plan, no reservations and the same previous proposals for every run. It differs from the smaller fixture above. Run `npx vitest run tests/engine/pulse.test.ts` for the invariants and `npx playwright test --grep 'guided Pulse'` for the UI regression.

| Scenario | Matched units | Fully matched requests | Homework club | Transport unavailable |
|---|---:|---:|---:|---:|
| Control | 245 | 10 | 1/13 | 56 |
| Add Saturday hours | 287 | 13 | 1/13 | 25 |
| Add weekday van | 275 | 11 | 12/13 | 12 |
| Both | 302 | 15 | 13/13 | 10 |

The hours option adds Saturday 09–12 to listings without weekend windows. The van has capacity 30, a 14 km range, four trips and weekday hours 09–17 from the central zone. Community gains of 42 and 30 sum to 72. The direct combined run gained 57, a difference of −15. This is a net interaction, not an identification of 15 specific duplicated items. The club became fully matched only in the combined run.

Pulse counts every requirement for a full match. The core benchmark’s goalsComplete counts essential needs. Transport unavailable counts only units with that unmet reason. The map combines transport and schedule conflicts. Nothing here measures completed deliveries or real-world outcomes.
