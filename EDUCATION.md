# Relay for Education (AccessED Hacks)

Branch: `accessed-education`, created 20 Dec 2026 from Relay `main`. The Education work was done on 20 Dec 2026 by an AI assistant (Claude, Anthropic) working in this repository at the participant's direction. All data is synthetic (the fictional town of Riverbend). No student records are collected.

## Devpost summary
A student who needs a laptop for homework rarely lacks only the laptop. Often there is no car, no shared free time with the donor, and nobody to drive it over. Listing sites show the item. Relay plans the whole handoff.

**Relay for Education** lets a family describe a need in English or Spanish. Relay removes private details, finds a compatible donated item, checks distance, pickup windows and volunteer drivers, and proposes a feasible plan. It explains why the plan works and names the learning task the item unlocks.

**Education Pulse** answers questions a district or nonprofit actually has, such as "Would five calculators or one more delivery shift help more students?" It adds each option to a copy of the community, re-runs the real allocator, and ranks the options by requests completed. It shows before and after counts and which barrier each option removes (missing supply, transport, schedule).

## Two-minute storyboard
1. 0:00–0:15, **Education landing.** What Relay coordinates: laptops, calculators, hotspots, textbooks, lab gear, supplies and tutoring.
2. 0:15–0:55, **Learner journey.** Click "Use an example" (no car, needs a laptop), then "Find a plan". Show the steps Relay understood, the laptop from the co-op, the volunteer driver and the Saturday window. Open "Why this works" and point to the "Enables: …" learning task. Switch to ES and repeat in Spanish.
3. 0:55–1:40, **Education Pulse.** Compare the ranked interventions: calculators complete Algebra II, while the delivery shift helps 3 requests. Point to before → after missing items, "Why it helps" with the removed barrier, and the requests that gain. Note that an extra driver helps 0 here, an honest result.
4. 1:40–2:00, **Free resources.** Point out the three types of help (physical, free materials, tutoring), with Desmos as a free calculator while a physical one is on its way.

## New on this branch vs pre-existing Relay
New:
- **Education page** at `#/education`, with a nav entry, EN/ES strings (`src/ui/i18n-edu.ts`) and styles.
- **Learner journey**, built from the existing pieces: `extractRequest` (rules reader with redaction), `plan()`, and `checkMatch` reasons.
- **Education Pulse**, running four education interventions through the existing `experiment()` counterfactual engine (`src/engine/pulse.ts`), plus a breakdown of unmet demand by school.
- **Synthetic education overlay** (`src/data/education.ts`), applied only inside the Education page.
- **Catalog:** new `calculator` function and `graphing-calculator` kind.
- **Curated list** of 6 free resources: Khan Academy, Desmos, OpenStax, PhET, Project Gutenberg and GCFGlobal.

Pre-existing and reused: the marketplace, requests, the allocator (min-cost flow with fairness), transport and scheduling checks, the counterfactual engine, i18n, the icons and the design system.

## Testing (20 Dec 2026)
- `tsc` passes.
- Vitest: 110/110 passed.
- `npm run build` succeeds.
- Playwright desktop project: 51 passed, 1 skipped.
- Browser checks:
  - The EN journey produced a laptop match by volunteer driver, Sat 9:00–10:00.
  - The ES journey produced the same match in Spanish.
  - Pulse produced four different real results.
  - No horizontal overflow at 360 px.

## Limitations (honest)
- The rules reader does not yet recognise "calculator"/"calculadora" in free text. Calculator demand exists only in the synthetic school request.
- There are no Education-specific e2e or axe tests yet. Keyboard use relies on native buttons, radios and selects, and has not been audited with a screen reader.
- The full mobile Playwright suite and the i18n key scan were not rerun on this branch.
- Offline access to Education is not advertised. The free resources are external sites and need internet.
- The learner's plan is a proposal, not saved, and not a promise until a giver confirms.
