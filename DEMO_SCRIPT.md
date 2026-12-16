# Demo script

Before recording:
1. Run `npm run build && npm run preview` (http://localhost:4180) or `npm run dev` (http://localhost:5180).
2. Open **Settings → Reset demo data** so the state is clean.
3. Use a desktop window about 1440 px wide.
4. Every number you'll see is computed live from the synthetic community. Say "demo community" or "synthetic", never "our users".

---

## 90-second version

| Time | Show | Say |
|---|---|---|
| 0:00 | Landing page | "When a family arrives in a new town, they don't need *a* laptop. They need beds, school supplies, coats, a computer and an interpreter, all at once. Today that's five apps and a lot of phone calls. Relay turns what a community has into what a family needs: one plan." |
| 0:12 | **More → Demo scenarios → A** | "This request was written in Spanish, in plain words." |
| 0:18 | Plan page: needs list + graph | "Relay split it into nine needs and built a plan from seven donors and three volunteer drivers. Every line is *proposed*. Nothing is promised until people agree." Open **Why this match?** on the laptop. |
| 0:32 | Mattress substitute row | "When it suggests a substitute, the family decides. It never swaps silently." |
| 0:38 | **Scenario E** | "Now a driver cancels on Saturday." Point to **What changed and why**. "Confirmed handoffs are kept, the bed is moved to another driver, and the family sees exactly what changed." |
| 0:52 | **Community** dashboard → bottlenecks | "For coordinators, Relay tests what would help most by re-running the planner. One more weekday van driver would complete two more requests." |
| 1:05 | **Allocation lab** | "And it's honest. On the same data, Relay helps more different requests and leaves fewer with nothing than first-come-first-served, but it completes one fewer request. That trade-off is a policy you can see and change." Point to the red "Relay does worse here" tag. |
| 1:20 | Click **ES** | "Free, bilingual, works offline, and it never asks about immigration status." |
| 1:28 | End | "Relay. Turn what we have into what we need." |

## 3-minute version

1. **Problem (0:00–0:25).** Use the landing page. Help today is one item at a time, first come, first served. The hard part is the *combination*: several items, several donors, someone to drive, and fair choices when there isn't enough.
2. **Ask in plain words (0:25–0:55).** Go to Request and type:
   > "Necesito 2 camas y una computadora para la tarea de mi hijo en casa, vivo en Calle Robles 15. No tengo carro."

   Click **Turn this into a checklist**. Show three things:
   - the address was removed, with a notice naming what was removed;
   - "Must be usable at home" is ticked;
   - "Read by: rules-v1 (works offline, on this device)".

   Edit a quantity to show that the person stays in control. Save.
3. **The plan (0:55–1:30).** On the new plan:
   - Show a chain in the graph: donor → driver → home. Click a node to highlight it.
   - Open **Why this match?** It lists hard requirements met, distance, and who carries the item.
   - Show **Other options** (alternatives) and an unmet need, if there is one, with its reason.
4. **Handoff (1:30–1:55).** Reserve one item → **Donor confirms** → **Mark collected** → type a wrong code, which is rejected → type the right code → **Mark complete**. Then **Impact** shows 1 completed, and the weight estimate is labelled as an estimate with its assumptions.
5. **Scarcity and fairness (1:55–2:20).** Run **Scenario D** (schools compete for computers) and scroll to **Who got the scarce items?**
   - Relay gives the three schools 6 / 5 / 3 laptops; first-come gives 12 / 2 / 0.
   - Click **Most items moved**: the fairness disappears and the numbers update live.
   - "The policy is inspectable, and we show where Relay is worse."
6. **Change happens (2:20–2:40).** Run **Scenario E**: the driver cancels, "What changed and why" appears, and confirmed items are kept.
   - Honest note if asked: our benchmark found that the "prefer the old plan" bonus barely matters. It is the *lock* on agreed handoffs that protects people.
7. **Coordinators (2:40–2:55).** On **Community**, the bottleneck list is computed by re-running the planner, and the zone map shows supply vs need.
8. **Close (2:55–3:00).** "Free for individuals and nonprofits. Everything you saw is a synthetic demo community. The next step is a pilot with a real newcomer network."

## Extra segments (pick one or two if you have time)
- **Holiday drive (30 s).** Open Drives → Winter warmth drive.
  - Progress shows matched / agreed / done, plus "if every match is confirmed".
  - Click **Find out**: the planner is re-run with one more donation or driver.
  - "Every number is computed from the plan. Nothing is typed in."
- **Compare objectives (30 s).** Move the *urgent* slider up.
  - The recommendation moves along the Pareto front. Urgent coverage rises (63% → 74%), and worst-off coverage falls to 0.
  - "There's no single fair policy. Relay shows the price of each one."
- **For business (30 s).** Open as Northwind, then Sites & costs: change the disposal cost.
  - The savings estimate updates, using *their* numbers, shown as estimated vs realized.
  - Records & impact: the CSV says it is not a tax receipt.
- **Live mode (30 s).** Use two browser profiles signed in as two accounts.
  - One reserves; the other sees it appear without a reload.
  - The handoff code is shown only to the requester.

## Things not to say
- "Thousands of families": there are no real users.
- "X% more efficient" as a real-world claim. Only quote synthetic benchmark numbers, and say they're synthetic.
- "Powered by Adaption", unless you finished PERSONAL_TASKS P3 and it is actually running and evaluated.
- "Tax-deductible". Relay's records are transaction records, not tax receipts.
- Anything from Insights' forecasts as real demand: the history is generated.
- "Nobody else does this". See COMPETITORS.md for what others already do.
