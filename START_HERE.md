# Start here

**Relay**: turn what we have into what we need. It is a free community coordination platform that turns one request into a complete plan: items from several donors, volunteer transport, fair allocation when supplies are short, and plans that survive change.

## 1. Read this first (2 minutes)
- **Everything in this repository was written by an AI assistant (Claude),** and every commit says so. Hackathon rules require code *you* wrote. Before submitting, do the tasks in **PERSONAL_TASKS.md**.
- **Nothing has been pushed, deployed or published.** There is no GitHub remote. Creating the repository is up to you.
- **All demo data is synthetic** (the fictional town of Riverbend). Don't present it as real.
- **The Adaption Labs integration is not connected**, because no credentials were available. Don't claim the Adaption prize unless you finish PERSONAL_TASKS P3.

## 2. Run it
```bash
cd ~/Developer/Relay
npm install
npm run dev            # http://localhost:5180
```
Production build, which also enables offline support:
```bash
npm run build && npm run preview   # http://localhost:4180
```

## 3. See it in 3 minutes
1. Close the welcome dialog.
2. Open **More → Demo scenarios**:
   - **A:** a family's Spanish request becomes a 9-need plan.
   - **E:** a driver cancels and the plan is rebuilt, with "What changed and why".
   - **D:** schools compete for laptops. See the Allocation lab and the "Who got the scarce items?" table.
   - **F:** the dashboard names the one resource that unlocks the most.
3. Use **Viewing as** (top bar) to switch between a family, a school, a business and the coordinator.
4. Click **ES** for Spanish.

## 4. Check it
```bash
npm run typecheck && npm test && npm run test:e2e && npm run bench
```

## 5. Documents
| File | What's in it |
|---|---|
| PERSONAL_TASKS.md | **What you must do yourself** before submitting |
| SUBMISSION.md | Devpost draft with `[YOU: …]` placeholders, AI disclosure, judge Q&A |
| DEMO_SCRIPT.md | 90-second and 3-minute demo scripts |
| PROGRESS.md | Done / not done / how to continue |
| ARCHITECTURE.md | How the engine and app work; privacy decisions; gaps |
| BENCHMARKS.md | Relay vs FCFS / nearest / manual, including where Relay is worse |
| TEST_RESULTS.md | Actual test results and the bugs they found |
| COMPETITORS.md | What existing products already do (with sources) |
| docs/ADAPTION.md | How to finish the Adaption integration |
| docs/screenshots/ | Desktop and mobile screenshots |
