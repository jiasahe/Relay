# Progress

Status at **16 Dec 2026, ~09:05 EST** (deadline 9:00 PM EST). All work so far was done by an AI assistant. See PERSONAL_TASKS.md.

## Done and verified (tests and/or browser check)

**P0, core**
- [x] Give flow:
  - assisted fill from a description (user verifies);
  - all fields: kind, attributes, quantity, condition, photo, availability, zone, delivery, range, restrictions, donate/lend/service, recurring;
  - validation, duplicate warning, matches shown after publishing.
- [x] Edit, pause and resume listings (Organization → inventory).
- [x] Request flow:
  - plain-language text in en/es → editable checklist (quantity, urgency, requirements, dependencies, substitutes, essential);
  - private details removed before storage.
- [x] Goal-based plan with honest states: proposed → reserved → confirmed → collected → delivered (with code) → completed. Release at any locked state. Proposals are never shown as agreed.
- [x] Multi-party chains, donor → volunteer driver → recipient: an interactive graph per plan and community-wide (Network).
- [x] No double-booking or over-allocation. These are invariants tested on all four methods.
- [x] Hard constraints vs soft preferences, with an explanation for each match ("Why this match?") and for each unmet need.

**P1**
- [x] Fair allocation by min-cost flow, with inspectable policy weights, compared live against FCFS, nearest and manual (Allocation lab, plus the "Who got the scarce items?" table).
- [x] Task-aware substitutions that need approval. Library access ≠ home computer, a loan ≠ to keep, stereo ≠ 400×.
- [x] Dynamic replanning that keeps locked agreements:
  - the "What changed and why" panel;
  - system messages to affected people;
  - "Driver can't make it" and "Donor withdraws item" buttons.
- [x] Bottleneck detection computed by the real engine: "+N complete requests", shown on Community and on Impact as "strategic donations".
- [x] Benchmarks: seed, 30 variations, replan stability, scale. Results include where Relay is worse.
- [x] Full English and Spanish. A test checks that every key exists in both.
- [x] Community dashboard: metrics, bottlenecks, unmet by type, shortages, idle supply, transport capacity, zone map with a table alternative, event log, stale and duplicate listings. Labelled synthetic.

**P2 and additional requirements**
- [x] Offline: a service worker plus localStorage, verified by an e2e test with the network off.
- [x] Accessibility:
  - axe shows 0 serious or critical issues on 8 pages × 2 viewports;
  - skip link, keyboard-operable graph, text size setting, reduce motion;
  - 40 px+ touch targets.
- [x] Mobile layout with bottom navigation. No overflow, tested against device width.
- [x] Photos, downscaled to 320 px and stored locally. No recognition.
- [x] CSV bulk import with per-row validation, and an example that includes a broken row.
- [x] Org profile, verification badge, members with roles, wishlist, inventory, moderation queue.
  - Verification is a **demo preset**: there is no real verification process.
- [x] Lending (loan days) and services (interpreting, tutoring, moving help, storage).
- [x] Recurring donation flag. Recurring shortages are shown on the dashboard.
- [x] Saved searches, messaging threads (local only), reports and moderation.
- [x] Shareable link that hides private details (`?share=1`). It only works on the same device, since there is no server.
- [x] Impact page: completed handoffs only, with a weight estimate labelled as such and its assumption table. CSV and JSON export, JSON import.
- [x] Handoff confirmation with a 6-digit code (not QR, and not secure; see ARCHITECTURE.md).
- [x] Duplicate and stale listing detection.
- [x] Onboarding dialog, empty states, an error boundary, an offline banner.
- [x] Adaption adapter, **prepared but not connected**. The UI says so. The rules fallback is always used.

## Not done (deliberately not faked)
- **Multi-user server.** Everything is on one device. The biggest gap for real use.
- Real notifications (SMS, email, push). Messages are in-app and local.
- QR codes, demand forecasting, campaigns, pooling purchases, resource passports.
- Real organisation verification, real maps and geocoding (fixed zones are used instead).
- Government and legal referral information. Without verified, dated sources it would risk fabricated guidance.
- Real Adaption Labs integration. Needs the participant's credentials: PERSONAL_TASKS P3.
- Real photo recognition.
- Enterprise features beyond the business model description (SUBMISSION.md).

## Exact continuation instructions
1. `cd ~/Developer/Relay && npm install`
2. `npm run dev` → http://localhost:5180, or `npm run build && npm run preview` → http://localhost:4180
3. Verify: `npm run typecheck && npm test && npm run test:e2e && npm run bench`
4. Do PERSONAL_TASKS.md P1 and P2 yourself, then fill in SUBMISSION.md.
5. Nothing has been pushed or published. Create the GitHub repository yourself.
