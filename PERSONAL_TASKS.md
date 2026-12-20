# Personal tasks: what YOU need to do before submitting

The [official rules](https://launchhacks-v.devpost.com/rules) require participant-written code within the hackathon window and disclosure of generative tools. [Devpost](https://launchhacks-v.devpost.com/) asks for source, a video and preferably version history. Claude Code and OpenAI Codex generated this build. Do not claim their changes as your own. A human contribution has not been verified.

If time is short, pick a small feature you can design, implement and test independently. One option is to estimate total volunteer hours from the trips in a plan. Choose and explain your assumptions, handle zero trips and test both cases. Keep your changes in a separate commit and explain them in your own words. Only the organizers determine eligibility.

The following ideas are suggestions. An evaluation dataset alone does not demonstrate participant-written code.

## P1 (~1 h): write your own independent extraction test set
- **Why:** `data/extraction/test.jsonl` (22 examples) was written by the same author as the rules, so the 98.6% F1 is optimistic. An independent set written by you is the most credible thing you can add.
- **Do:**
  1. Write 25+ new requests in `data/extraction/participant.jsonl`, in the same format.
  2. Mix English and Spanish, and include messy phrasing: typos, run-on sentences, mixed languages, numbers as words.
  3. Include 3+ with private details that must be removed. Use invented details only.
  4. **Don't open `src/engine/extract.ts` while you write them.**
- **Then:** run `npx tsx scripts/eval-extraction.ts participant` and put the real numbers in BENCHMARKS.md §5, even if they're bad.

## P2 (~1–2 h): add one engine feature yourself
Pick one:
- **All shared pickup times.** `commonWindow()` in `src/engine/compat.ts` returns the first shared hour.
  1. Write `allSharedWindows()`, which returns every shared hour.
  2. Show the options on a handoff in `src/ui/pages/Plans.tsx`.
  3. Test it in `tests/engine/engine.test.ts`.
- **Volunteer-hours metric.** In `src/engine/analytics.ts`, estimate the hours of each trip from km plus a fixed stop time. State your assumption in a comment.
  1. Add it to the `Metrics` type.
  2. Show it on the Allocation lab page.
  3. Add it as an eighth objective in `src/engine/objectives.ts`.
  4. Test it.

## P3 (for the Adaption prize, ~2–4 h + credits): connect Adaption Labs for real
- **Why:** everything is prepared but **not connected**, and the app says so. The key and the credits are tied to your Adaption account.
- **Do:** follow `docs/ADAPTION.md` steps 1–7.
  1. Build the dataset.
  2. Run `adaption/adapt.py` without `--run` first, to see the credit estimate.
  3. Adapt or train.
  4. Set the server's environment variables.
  5. Run `scripts/eval-adaption.ts`.
  6. Report the remote result **and** the rules baseline in BENCHMARKS.md, including if the remote one is worse.
- **Don't claim the Adaption prize unless it is running and evaluated.**

## P4 (~1–2 h): plan in a Web Worker
- **Why:** at 808 listings a full re-plan takes about 1.11 s (BENCHMARKS §4), which freezes the page. The Trade-offs page works around this with `setTimeout` slices.
- **Do:**
  1. Move `plan()` for the store's memo into a Web Worker. Vite supports `new Worker(new URL('./plan.worker.ts', import.meta.url), { type: 'module' })`.
  2. Show "updating plan…" while it runs.
  3. Measure input latency before and after.

## P5 (~1 h): a deletion request flow
- **Why:** people can export their data (`GET /api/me/export`) but cannot ask for deletion from inside the app.
- **Do:**
  1. Add a "Delete my account" action in `server/actions.ts`.
  2. Anonymise the person's open goals and listings. **Financial-style records stay**: completed handoffs keep a "Former member" placeholder.
  3. End their sessions.
  4. Add a server test in `tests/server/server.test.ts`.

## Before you submit
1. Create the GitHub repository yourself and push your commits. **Nothing has been pushed by the assistant.**
2. Fill in every `[YOU: …]` in SUBMISSION.md in your own words, especially Inspiration, Challenges and the AI disclosure.
3. Record the demo video yourself, following DEMO_SCRIPT.md.
4. Re-run the checks and update TEST_RESULTS.md and BENCHMARKS.md with your run:
   ```bash
   npm run typecheck && npm test && npm run test:e2e && npm run bench
   ```
5. If you host it, follow DEPLOY.md. That is publishing, so it's your decision.
6. Deadline: **16 Dec 2026, 9:00 PM EST**, as shown on the Devpost page when it was checked.
