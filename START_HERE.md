# Start here

[Watch the captioned demo](docs/demo/Relay.mp4) · [Guided walkthrough](docs/JUDGES.md) · [Launch checklist](LAUNCH.md)

From Home, choose **Guided demo**. Select the two suggested interventions and open Homework club to inspect the separate and combined results.

**Relay**: turn what we have into what we need. It is a free community coordination platform that turns one request into a complete plan: items from several donors, volunteer transport, fair allocation when supplies are short, and plans that survive change.

## 1. Read this first (2 minutes)
- **Eligibility comes first.** Claude and OpenAI Codex generated code. Document your personal code and cite both tools. See [personal tasks](PERSONAL_TASKS.md) and the [submission checklist](LAUNCH.md).
- **Nothing has been pushed, deployed or published.** There is no GitHub remote.
- **All demo data is synthetic:** the fictional town of Riverbend, seasonal drives, business profiles and 104 weeks of generated history. Don't present any of it as real.
- **Adaption Labs is prepared but not connected or tested.** Don't claim the Adaption prize unless you finish PERSONAL_TASKS P3.

## 2. Run it
**Demo mode** runs in the browser and needs no server:
```bash
cd ~/Developer/Relay
```
```bash
npm ci
```
```bash
npm run dev
```
Then open http://localhost:5180.

**Live mode** uses real accounts and a shared state across browsers. Run the API server in a second terminal:
```bash
npm run server
```
It listens on 8788, with its database in `data/dev.db`. Then click **Use the live community** in the dark banner. Each person signs up with an email and password; to make yourself a coordinator, start the server with `RELAY_ADMIN_EMAILS=you@example.org npm run server`. Open a second browser profile to see two people coordinating.

Production build (also enables offline support):
```bash
npm run build && npm run preview
```
Then open http://localhost:4180. For hosting, see **DEPLOY.md**.

## 3. See it in 5 minutes
1. Start with **A place to study**. Add a driver, a Saturday window and a chair. Remove the driver to see the plan lose the desk. Open **Discover** and filter to fully matched plans.
2. **Drives → Winter warmth drive:**
   - progress counts what is matched, agreed and done;
   - transport shows what is blocked;
   - **Find out** re-runs the planner to show what one more donation or driver would unlock.
3. **More → Demo scenarios:**
   - **A:** a Spanish request becomes a 9-need plan;
   - **E:** a driver cancels, and you see "What changed and why".
4. **More → Compare objectives:** move the sliders. The real planner runs on dozens of weightings, and you get the Pareto front and what each choice costs. The urgent-first weighting raises urgent coverage from 63% to 74% but drops worst-off coverage from 17% to 0%.
5. **Map:** offers, requests, planned routes and shortages, at neighbourhood level.
6. **More → For business** (open as Northwind):
   - surplus stock and bulk pickups;
   - savings computed from *their own* cost inputs;
   - CSV records that say plainly they are not tax receipts.
7. Use **Viewing as** to switch persona. Click **ES** for Spanish.

## 4. Check it
```bash
npm run typecheck && npm test && npm run test:e2e && npm run bench
```
There is no linter configured. The strict TypeScript check is the static check.

## 5. Documents
| File | What's in it |
|---|---|
| PERSONAL_TASKS.md | **What you must do yourself** before submitting |
| SUBMISSION.md | Devpost draft with `[YOU: …]` placeholders, AI disclosure, judge Q&A |
| DEMO_SCRIPT.md | 90-second and 3-minute demo scripts |
| PROGRESS.md | Done / not done / how to continue |
| ARCHITECTURE.md | Engine, live server, diagrams |
| SECURITY.md | Privacy and security review, residual risks |
| DEPLOY.md | How to host it (not done) |
| BENCHMARKS.md | Relay vs baselines, objectives, forecasting, including where Relay is worse |
| TEST_RESULTS.md | Actual test results and the bugs they found |
| COMPETITORS.md | What existing products already do (with sources) |
| docs/ADAPTION.md | Adaption: verified facts, what's prepared, exact steps |
| docs/screenshots/, docs/charts/ | Screenshots (desktop + mobile) and benchmark charts |
