# Demo script

Before recording:
1. Run `npm run build && npm run preview` (http://localhost:4180) or `npm run dev` (http://localhost:5180).
2. Use a fresh browser profile in demo mode to preserve existing work.
3. Record at 1440 × 900. Keep the Riverbend demo label visible. Rehearse once and trim pauses.

## 90-second version

[Captioned MP4](docs/demo/Relay.mp4) · [Timed transcript](docs/demo/Relay.srt)

Codex recorded the real production preview in a clean Playwright context using synthetic data. The cut includes captions, a cursor indicator, held frames and cuts between pages. It has no audio. Use your own voice if narrating. The controls in the video execute actual application actions. Replay it on a fresh demo because prior changes can alter the numbers.

| Time | Show | Suggested narration |
|---|---|---|
| 0–6 s | Home | A school has a laptop. A neighbour has a desk. Why can’t a student use either one? |
| 6–12 s | Connect the driver | The family has no car. A volunteer driver makes the desk reachable. |
| 12–17 s | Add Saturday | A Saturday pickup window lets the school and the family coordinate. |
| 17–23 s | Add the chair | One chair completes the plan. All three handoffs still need confirmation. |
| 23–29 s | Guided demo | Now zoom out. Which change could help the most across Riverbend? |
| 29–36 s | Pulse step 1 | Opening Saturday pickup across eligible offers adds 42 matched units and fills three more plans. |
| 36–43 s | Pulse step 2 | Add a weekday van. The planner now matches 57 more units than the original plan. |
| 43–49 s | Compare results | The two changes overlap. Counting their separate gains would overstate the result by 15 units. |
| 49–56 s | Select Homework club | The homework club gets 1 of 13 items with extra hours, 12 with a van, and all 13 together. |
| 56–62 s | Select a donor | Trace the proposed handoffs. Relay checks item fit, shared time, vehicle capacity and distance. |
| 62–70 s | Map and cluster zoom | Green shows offers. Amber shows requests. The map uses fictional neighbourhoods. |
| 70–76 s | Business surplus → hotel | A hotel has 230 items to clear. Preview what can actually move before listing anything. |
| 76–81 s | Enable delivery and enter $12 | Offer delivery and enter disposal costs. Savings depend on the proposed handoffs going ahead. |
| 81–86 s | Scenario E | When a driver cancels, Relay looks for a replacement and shows the family what changed. |
| 86–90 s | Home | One request. One whole plan. Free community exchange in English and Spanish. |

## 3-minute version

1. **Problem (0:00–0:25).** Use the opening two shots above. Show the study space and the three different barriers. Explain that each action changes the input to the allocator.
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
