# Relay

**One request. One whole plan.**

[Watch the 90-second demo](docs/demo/Relay.mp4) · [Transcript](DEMO_SCRIPT.md) · [Explore Relay Pulse locally](http://localhost:5180/#/pulse)

A school has a laptop. A neighbour has a desk. A student still has nowhere to study because pickup times conflict, the family has no car and a chair is missing. [Try Relay locally](http://localhost:5180/) and change those conditions one at a time. Each click runs the same planner that coordinates community offers.

![Interactive study setup after three changes](docs/screenshots/19-study-desktop.png)

Relay is a free community coordination platform. Someone describes what they need in their own words, in English or Spanish. Relay proposes a plan and flags gaps.
- which items, from which donors;
- which volunteer can carry them, and when everyone is free;
- who gets the scarce things when there isn't enough, with the trade-offs of each policy measured and shown;
- what changes when a driver cancels, while keeping agreed handoffs.

## What can two contributions do together?

In the fictional homework club, Saturday hours alone leave the plan at 1 of 13 items. A weekday van alone brings it to 12. Combine both and the plan reaches 13. Across Riverbend, adding the two individual gains would double count some of the benefit. Pulse reruns the combination to measure it directly.

![Combined impact in the simulated community](docs/screenshots/20-pulse-desktop.png)

Open **Guided demo** and press Step 1 and Step 2. Select the homework club to inspect its handoffs. Try **Business surplus** to test a batch with your own cost assumptions. All projections are local. [See the measurement details](BENCHMARKS.md#pulse-combined-interventions).

> **Demo data is synthetic.** Every person, organisation, listing, request, drive, business profile and history week belongs to the fictional town of Riverbend. No real users, donations or partnerships are claimed.

## Quick start
Use Node 24 and the checked-in lockfile.
```bash
npm ci
```
Start the demo (no server needed) at http://localhost:5180:
```bash
npm run dev
```
For live multi-user mode, also run the API server in a second terminal (port 8788), then click "Use the live community":
```bash
npm run server
```

## What's inside
- **Engine** (`src/engine`, pure TypeScript):
  - hard-constraint matching;
  - min-cost-flow allocation with fairness and a volunteer transport repair loop;
  - FCFS / nearest / manual baselines;
  - multi-objective comparison with an exact Pareto front;
  - replanning that keeps agreements;
  - bottleneck and what-if analysis by re-running the planner;
  - drive progress, map layers, forecast backtests, business reports;
  - en/es request extraction with redaction.
- **Server** (`server/`, Node 24 + SQLite):
  - accounts and organisations with roles;
  - server-side validation and permissions for every action;
  - live push (SSE), per-viewer private views;
  - one-time handoff codes, share tokens, audit log, rate limits, CSP.
- **App** (`src/ui`, React 19):
  - discover, give (with CSV import), request, plans with the handoff lifecycle;
  - drives, community map, insights, compare objectives;
  - Relay for Business, item passports with QR codes, volunteer sign-up, messages, moderation, impact.

  It works offline and on mobile.
- **Tests:**
  - 110 Vitest tests;
  - 108 Playwright checks (desktop, mobile and live two-browser), with axe checks on 20 pages;
  - benchmarks on 30 randomly varied communities, with charts in `docs/charts/`.

See [START_HERE.md](START_HERE.md) for the guide, [BENCHMARKS.md](BENCHMARKS.md) for results (including where Relay does worse), [ARCHITECTURE.md](ARCHITECTURE.md) for how it works, [SECURITY.md](SECURITY.md) for the privacy review, and [DEPLOY.md](DEPLOY.md) for hosting.

## What the measurements mean

On a fixed synthetic benchmark, the balanced planner matched something for 22 of 29 requests and fully matched 13. First come matched something for 21 and fully matched 14. [See all comparisons](BENCHMARKS.md). The interactive demo also includes seasonal campaigns, so its totals differ. A proposed match still requires agreement and a handoff.

[Explore the marketplace](docs/screenshots/18-discover-desktop.png) · [Inspect the map](docs/screenshots/12-map-desktop.png) · [Review a plan](docs/screenshots/02-plan-famA-desktop.png)

## Scripts
| Command | Does |
|---|---|
| `npm run dev` | Dev server on port 5180 (proxies `/api` to 8788) |
| `npm run server` | Live API server on port 8788, database `data/dev.db` |
| `npm run build` / `npm run preview` | Typecheck + production build / serve it on port 4180 |
| `npm start` | Production server (API + built app); set `PORT`, see DEPLOY.md |
| `npm run typecheck` | `tsc --noEmit` (strict). No linter is configured. |
| `npm test` | Vitest (engine, server, UI) |
| `npm run test:e2e` | Playwright (production build + live server) |
| `npm run bench` | Benchmarks + extraction evaluation → `bench/results/` |
| `npx tsx scripts/charts.ts` | Redraw `docs/charts/` from the benchmark results |

## Authorship
OpenAI Codex assisted with the final interface, simulated scenarios, tests, benchmarking and submission materials. The initial code and documents were generated by Claude (Anthropic) in Claude Code. Commits authored "Claude (AI assistant)" are AI-generated. See SUBMISSION.md, section "AI disclosure".

## License
[YOU: choose a license, e.g. MIT, before publishing.]
