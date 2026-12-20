# Devpost submission: DRAFT

This is a draft for **you** to edit. Fields marked `[YOU: …]` must be written by you, in your words, and must be true. Do not submit without reading the AI disclosure section. It matters for eligibility.

---

## Project name
Relay

## Tagline (≤ 200 chars)
One request brings neighbours together. Relay finds the items, a driver and a shared time, then shows what still stands between a family and a complete plan.

## Inspiration
[YOU: why *you* care. A personal or local story, if you have one. Don't invent one.]

## What it does

A school has a laptop. A neighbour has a desk. For a family without a car, both can be out of reach. In Relay’s fictional Riverbend demo, add a Saturday pickup window, connect a driver and offer a chair. A student’s study space fills in as each handoff becomes possible. Remove the driver and see exactly what falls through.

**What if the missing resource is a ride?** In the simulated Riverbend community, a homework club needs 13 items. Saturday hours alone leave it with one match. A weekday van alone gets it to 12. Together they cover all 13. Across the community, the same changes separately add 42 and 30 matched units, but their combined gain is 57. Relay Pulse runs the combination so a coordinator can see where contributions overlap and which requests lose out.

Basic exchanges are free. A coordinator can test whether another driver, a new donation or a longer pickup window would cover more needs before asking the community for help.

- **Ask in your own words, in English or Spanish.** "Necesito 2 camas y una computadora para la tarea de mi hijo, no tengo carro" becomes a checklist you can edit. Relay never asks for immigration status, IDs or health details. Rules try to remove sensitive details, but can miss them. By default the text itself isn't stored at all.
- **One plan, many helpers.** Relay finds items from several donors and proposes volunteer drivers who are free at the same time as both sides. Every match comes with an explanation. Each handoff moves through proposed → reserved → confirmed → collected → delivered → completed, and a proposal is never shown as agreed.
- **Real multi-user coordination.** Accounts, organisations with roles, live updates across browsers, and one-time handoff codes issued by the server. Every action is permission-checked on the server.
- **Visible trade-offs.** The Compare objectives page runs the real planner on about 20 weightings and shows the Pareto front across 7 objectives. Prioritizing urgent needs can reduce coverage for other requests. Relay says so, and doesn't call any policy universally fair.
- **Plans that survive change.** When a driver cancels, the planner tries to reroute agreed handoffs and flags those at risk, and everyone sees "what changed and why".
- **Drives:** for example winter warmth, toys and books, or meals. Progress is computed from the plan (matched / agreed / done). What-ifs re-run the planner: for the meal-kit drive, one more weekday driver moves 16 more kits.
- **Community map and insights:**
  - unmet demand, transport blockers, and the donations that would unlock the most;
  - forecasts with honest backtests on clearly labelled synthetic history. The seasonal model mostly lost.
- **Relay for Business:**
  - surplus stock, recurring batches, multi-site, bulk CSV;
  - grouped pickups;
  - savings estimated from the business's *own* cost inputs, shown as estimated vs realized;
  - equipment lending and employee volunteering;
  - CSV records that say they are not tax receipts.
- Item passports with QR codes, private share links, CSV import, moderation, offline support, accessibility (axe: 0 serious issues on 20 pages × 2 viewports). No payments.

## How we built it
- TypeScript, React 19 and Vite. The engine is pure TypeScript, separate from the UI. One shared reducer runs in the browser (demo mode) **and** on a Node server (live mode), with SQLite (`node:sqlite`), Server-Sent Events, scrypt and HttpOnly sessions.
- Allocation is **min-cost flow** with concave per-need value for fairness:
  - a repair loop books volunteer transport (capacity, range, shared free hour, consolidated trips) and enforces dependencies;
  - three baselines use the same constraints;
  - multi-objective comparison works by re-running the planner and computing the exact Pareto front.
- Matching is **hard constraints first**, so text similarity can never make an incompatible item score.
- Request understanding uses an offline rules extractor (en/es) with redaction, evaluated on 22 synthetic examples used during development. An Adaption Labs path is prepared (dataset, guarded adaptation script, server proxy, validated fallback, evaluation script) but **not connected**.
- Tests:
  - 110 Vitest tests (engine, server and UI), including cross-user permission tests and concurrent-reservation conflicts;
  - 108 Playwright checks on desktop and mobile, including live multi-user flows and axe accessibility checks.

  See TEST_RESULTS.md and BENCHMARKS.md.

## Challenges we ran into
[YOU: write about what *you* struggled with while doing your part (PERSONAL_TASKS).] Honest technical ones from the build, which you can use if you understand them:
- Making fairness and transport work together. Flow doesn't know about vehicles, so it needed a re-solve loop.
- A benchmark showed the "prefer the old plan" replanning bonus barely helped. We kept the lock on agreements and reported it honestly.
- Mobile layout bugs that only showed up on a real-size emulated phone.

## Accomplishments we're proud of
Two accounts in different browser engines coordinated a shared request through reservation, confirmation, collection, code-verified delivery and completion against the local server. This was a controlled test with synthetic accounts.

## What we learned
A single score can hide who gets left out. On the fixed synthetic benchmark, balanced allocation helped 22 requests against 21 for first come. First come fully matched 14 requests against Relay’s 13. The interface shows both measures so coordinators can see the choice.

## What's next
- A pilot with one real newcomer network, school district or food bank.
- Connecting and evaluating Adaption Labs on real-style requests (with consent), and keeping whichever reader is measurably better.
- Real notifications, identity and organisation verification, and a faster incremental solver.

## Built with
typescript, react, vite, node.js, sqlite, server-sent-events, vitest, playwright, axe-core, qrcode [YOU: add Adaption only if PERSONAL_TASKS P3 is done and running]

## Business model
- **Free** for individuals, households, nonprofits, schools and mutual-aid groups, always. That covers giving, requesting, matching, plans and handoffs. No payment processing, no ads, no selling data.
- Possible revenue (ideas, **not validated**, and **no billing exists in the app**):
  - paid business tools: automated bulk matching, multi-site reporting, downloadable records;
  - city or county licences for disaster-response coordination;
  - grants.
- Relay never implies that a donation is tax-deductible. Records are transaction records only.

## AI disclosure (required by LaunchHacks V rules)
> [YOU: rewrite this truthfully, at the time you submit.]
>
> I used Claude by Anthropic in Claude Code to generate the initial application, allocation engine, tests and documentation. OpenAI Codex helped redesign the interface, build Relay Pulse, contribution previews and marketplace features, run tests and benchmarks, draft the documentation and submission materials, and produce a captioned Playwright recording of the app. My own code was [YOU: describe only what you personally wrote, link the commit and explain how you tested it].

Check the [rules](https://launchhacks-v.devpost.com/rules) before submitting.

## Data disclosure
All people, organisations, listings and requests in the demo are **synthetic** (the fictional town of Riverbend). No real users, donations, partnerships or impact are claimed. Benchmark numbers come from synthetic data.

## Prize tracks
- **Overall / Best Solo:** [YOU: confirm you're solo.]
- **Best Use of Adaption:** only if the Adaption integration is actually connected and evaluated (PERSONAL_TASKS P3). The current build has everything prepared (docs/ADAPTION.md) but does **not** use Adaption.

## Judge Q&A prep

**"Isn't this just Buy Nothing / Nextdoor?"**
Gifting and referral networks already connect people with resources. Relay focuses on testing what combination of offers, drivers and time windows would fill a whole request. See COMPETITORS.md for the limits of that comparison.

**"How is this different from Unite Us or Findhelp?"**
Those refer *people to agencies*, with case management and HIPAA compliance we don't have. Relay moves *things, services and volunteer time to a goal*. A real deployment would likely connect to them.

**"Is the AI doing the matching?"**
No. Matching is a deterministic optimiser with hard constraints, so it is explainable and testable. Text understanding is rule-based today. An Adaption path is prepared but not connected, so we make no claim about it. Any model output would be validated against the catalog, with a fallback.

**"Does fairness cost anything?"**
Yes. On the fixed synthetic benchmark, Relay fully matches 13 requests vs FCFS's 14, but helps 22 vs 21 and leaves 7 vs 8 with nothing. Across 30 random variations it helped more requests in 29, but completed fewer in 5 of 30 vs FCFS. You can change the policy live.

**"How do you know it works for real people?"**
We don't yet. Everything is synthetic, and the extraction test set is small and was written by the same author as the rules. The next step is a pilot.

**"Privacy?"**
No immigration status, IDs or health information is asked for, and if typed they are stripped before saving. That is tested end to end. There are no street addresses, only neighbourhoods. The original text is visible only to the requester and agreed helpers.

**"Does it scale?"**
808 listings plan in about 1.8 s (docs/charts/planning-time.svg), and the time grows faster than linearly. City scale would need an incremental or server-side solver, run off the request path.

**"Is it really multi-user?"**
Yes, in live mode: accounts, organisations with roles, server-side permission checks on every action, and live push to every open browser. The e2e suite runs two real accounts against the server. It has not been load-tested or externally security-reviewed (SECURITY.md).
