# Personal tasks: what YOU need to do before submitting

**Read this first.** LaunchHacks V requires that *the participant* writes meaningful code, cites AI use, and has a real GitHub history. Right now, **every line in this repo was written by an AI assistant (Claude).** Every commit is authored "Claude (AI assistant)" so that this is visible and honest. Submitting it as-is would break the rules and misrepresent your work.

The tasks below are real, self-contained pieces you can own. Each one makes Relay better and gives you something true to say to judges. Do them yourself: type the code, run it, and commit it under your own name. You can use AI as a helper if the rules allow, but cite it.

Suggested minimum: **P1 + P2 + one of P3/P4/P5.**

## P1 (required, ~1 h): write your own independent extraction test set

- **Why:** the current test set (`data/extraction/test.jsonl`) was written by the same author as the rules, so the 98.6% F1 is optimistic. An independent set from you is the single most credible thing you can add.
- **Do:**
  1. Write 25+ new requests in `data/extraction/participant.jsonl`, in the same format.
  2. Mix English and Spanish, and include messy real-life phrasing: typos, run-on sentences, mixed languages, "my son needs…", numbers as words.
  3. Include 3+ with private details that must be removed.
  4. **Do not look at `src/engine/extract.ts` while writing them.**
- **Then:**
  1. Run `npx tsx scripts/eval-extraction.ts participant`.
  2. Paste the real numbers into BENCHMARKS.md, even if they're bad. Bad numbers honestly reported are worth more than good ones.

## P2 (required, ~1–2 h): add one feature to the engine yourself

Pick one:
- **"Rush" urgency policy:** add a policy to `POLICIES` in `src/engine/allocate.ts` that only serves urgency-3 needs first, then everything else. Add a test in `tests/engine/engine.test.ts` proving that urgent needs are served first.
- **Pickup-time suggestion:** in `src/engine/compat.ts`, `commonWindow()` returns the first shared hour. Write `allSharedWindows()` that returns every shared hour, show the options in `AllocRow` (`src/ui/pages/Plans.tsx`), and test it.
- **New metric:** "volunteer-hours". Estimate the hours each trip takes from km (state your assumption) in `src/engine/analytics.ts`, show it in the Allocation lab, and test it.

## P3 (for the Adaption prize, ~2–4 h): connect Adaption Labs for real

- **Why:** the adapter in `src/engine/adapters/adaption.ts` is prepared but **not connected**, and the UI says so. Only you have the Adaption credits, which are tied to your signup email.
- **Do:** follow `docs/ADAPTION.md`. In short:
  1. Use your Adaption credits to build or fine-tune a request-to-JSON model on `data/extraction/dev.jsonl` (synthetic, labelled).
  2. Write a tiny server-side proxy that holds the key. Never put it in the browser.
  3. Set `VITE_RELAY_EXTRACT_URL`.
  4. Make the Request page call `adaption.extract()` instead of `extractRequest()`.
  5. Evaluate on `test.jsonl` **and** your P1 set against the rules baseline, and report both, honestly.
- **Do not claim the Adaption prize unless this is actually running.**

## P4 (~1 h): QR codes for handoffs

- Today handoffs use a 6-digit code (`handoffCode` in `src/ui/store.tsx`).
- Add QR rendering of the code on the plan page, using a small, well-known library or your own encoder, plus a scan-or-type field.
- Note in ARCHITECTURE.md that it is still not secure without a server.

## P5 (~1–2 h): faster solver or a server

- The benchmark shows 808 listings take about 1.9 s.
- Either profile and speed up `flow.ts`, for example with Dijkstra plus potentials instead of SPFA, or move `plan()` into a Web Worker so the UI never freezes.
- Measure before and after with `npm run bench`.

## Before you submit
1. Make the GitHub repository yourself. **I did not push anything.** Then push your own commits.
2. Fill in every `[YOU: …]` placeholder in SUBMISSION.md in your own words, especially "What I built" and "AI disclosure".
3. Record the demo video yourself, following DEMO_SCRIPT.md.
4. Re-run `npm run typecheck && npm test && npm run test:e2e && npm run bench` and update TEST_RESULTS.md and BENCHMARKS.md with your run.
5. Check the deadline: **16 Dec 2026, 9:00 PM EST**, as shown on the Devpost page when checked earlier today.
