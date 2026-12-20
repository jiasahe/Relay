# Progress

Status at **16 Dec 2026, ~15:30 EST** (deadline 9:00 PM EST). All work so far was done by an AI assistant. See PERSONAL_TASKS.md.

## Pulse release · 20:12 Eastern

Release checks passed for Pulse, guided Copilot questions, contribution previews, the business simulator and the new mobile menu. The local 90-second MP4 has captions and no audio. See [LAUNCH.md](LAUNCH.md) for submission steps. The earlier progress entries below are historical. A participant contribution, external upload and submission have not been verified.

## Evening handoff

The interactive study setup is now on the homepage. Discover links needs to Give and highlights proposals in fully matched plans. The schematic map clusters by neighbourhood. Community previews the loss of assigned drivers and unreserved offers. Settings opens the optional welcome guide. See LAUNCH.md and TEST_RESULTS.md for the latest checks. Claude Code and OpenAI Codex contributed to the build.

## Final sprint (afternoon of 16 Dec), done and verified
- [x] **Live multi-user server** (`server/`):
  - accounts with scrypt passwords and HttpOnly sessions;
  - acting for an organisation by role;
  - every action validated and permission-checked on the server;
  - SSE push, per-viewer filtered views, audit log, rate limits, CSP;
  - server-issued one-time handoff codes;
  - concurrent-reservation conflicts return 409 (tested).
- [x] **Allocation objectives** (More → Compare objectives): 7 measured objectives, ~20 candidate weightings run on the real planner, exact Pareto front, recommendation under your weights, "push one goal" extremes, and "Use this weighting". No policy is called universally fair.
- [x] **Community map:**
  - offers, requests, organisations, driver range, planned routes, shortages;
  - approximate positions (zone + fixed offset);
  - filters for category, urgency, availability, distance and transport;
  - a table alternative.
- [x] **Drives / campaigns:**
  - 7 templates;
  - progress from the plan (needed / matched / agreed / done);
  - transport blockers, drive-only pledges, drive-limited what-ifs;
  - holiday banner in evergreen/cream. All numbers are computed.
- [x] **Demand insights:**
  - unmet demand by function, with reasons, plus driver use and excess supply;
  - the donations that would unlock the most;
  - what-ifs that re-run the planner;
  - forecast backtests on **synthetic** history, where seasonal mostly loses (reported).
- [x] **Relay for Business:**
  - surplus stock with recurring batches, multi-site, bulk CSV;
  - bulk pickups grouped by window and route;
  - estimated vs realized savings from the business's own cost inputs (admin-only, private);
  - equipment lending and employee volunteering;
  - CSV records saying they are not tax receipts.
- [x] **Item passports** (QR + handoff chain), **share links** for live requests (random token, no names; a forged token is tested), organisation creation, invites, verification requests and a volunteer page.
- [x] **Adaption Labs prepared, not connected:**
  - training-set builder;
  - guarded `adapt.py` that estimates credits first;
  - server proxy plus validated fallback in the Request page;
  - remote eval that refuses to run without credentials.
- [x] Design pass at mobile and desktop (map first on phones, scrollable business tabs, halo labels). axe shows 0 serious or critical issues on 16 pages × 2 viewports.
- [x] SECURITY.md privacy review: structural protections, where regex is used, residual risks. Messages warn before sending something that looks like a phone number or address.
- [x] Security review fixes: names of people asking for help are pseudonymised by the server; a forged `X-Forwarded-For` no longer bypasses login limits; malformed input gives 400.
- [x] First download cut from 208 KB to 173 KB (gzip): less-used pages and the QR library load on demand and are pre-fetched when idle, for offline use.
- [x] DEPLOY.md, ARCHITECTURE diagrams, benchmark charts (`docs/charts/`, generated from results), and 34 screenshots.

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
- [x] Shareable link that hides private details: a server token in live mode, a `?share=1` preview in demo mode.
- [x] Impact page: completed handoffs only, with a weight estimate labelled as such and its assumption table. CSV and JSON export, JSON import.
- [x] Handoff confirmation with a 6-digit code. In live mode it is server-issued, one-time and locks after 5 wrong tries. In demo mode it is local and for demonstration only.
- [x] Duplicate and stale listing detection.
- [x] Onboarding dialog, empty states, an error boundary, an offline banner.
- [x] Adaption adapter, **prepared but not connected**. The UI says so. The rules reader is used unless a server is configured with credentials.

## Not done (deliberately not faked)
- **Adaption Labs connection and evaluation.** Needs the participant's account and credits (PERSONAL_TASKS P3).
- Real notifications (SMS, email, push). Notifications are in-app only.
- Real organisation and identity verification. Coordinators review requests by hand.
- Real geocoding and maps. Fixed neighbourhood zones are used instead, on purpose.
- Government, legal, benefits or immigration guidance. Without verified, dated sources it would risk fabricated guidance.
- Photo recognition.
- Pooled purchasing and any payments. Basic exchanges are free, and paid business tools are described as *planned*, with no billing code.
- Account deletion in-app (export exists; see PERSONAL_TASKS P5).
- Hosting. See DEPLOY.md; nothing is deployed.

## Exact continuation instructions
1. `cd ~/Developer/Relay && npm install`
2. Demo: `npm run dev` → http://localhost:5180. Live: also `npm run server` (port 8788), then "Use the live community".
3. Verify: `npm run typecheck && npm test && npm run test:e2e && npm run bench`. Then run `npx tsx scripts/charts.ts` to redraw the charts.
4. Write and test your own contribution (ideas in PERSONAL_TASKS.md), then fill in SUBMISSION.md.
5. Nothing has been pushed or published. Create the GitHub repository yourself.
