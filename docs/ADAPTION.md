# Adaption Labs integration: status and how to finish it

**Status: not connected.** No Adaption credentials or API documentation were available while building this. The Settings page displays this status live (`adaption.status()`). Every request is currently understood by the offline rules extractor `rules-v1`.

## What is prepared

The adapter is in `src/engine/adapters/adaption.ts`:
- `adaption.isConfigured()` is true only if `VITE_RELAY_EXTRACT_URL` is set at build time.
- `adaption.extract(text)`:
  1. Runs the rules extractor first, which also performs redaction.
  2. If configured, sends **only the redacted text** to your proxy, with a 4 s timeout.
  3. Validates the answer strictly with `sanitizeRemote()`. Unknown functions and out-of-range quantities are dropped.
  4. Falls back to the rules result on any error.

The Request page does **not** call it yet. Switching it over is part of the task.

## Steps

1. **Dataset.** `data/extraction/dev.jsonl` has 20 synthetic, hand-labelled examples (en/es). Each has `text` and the expected `needs` (fn, kind, quantity, requires) plus `canPickUp`. Generate more training data if Adaption supports it, but label it as synthetic. Keep `test.jsonl` and your own `participant.jsonl` **out of training**.
2. **Model.** Use Adaption's tools to adapt a model that outputs JSON in this shape:
   ```json
   { "needs": [{ "fn": "computer", "kind": "laptop", "quantity": 1, "requires": { "home": true } }], "canPickUp": false, "urgency": 3 }
   ```
   `fn` and `kind` must be ids from `src/engine/catalog.ts`.
3. **Proxy.** This is a tiny server you run, for example a serverless function. It reads the API key from an environment variable, accepts `POST {text}`, calls your model, and returns the JSON above. Never ship the key to the browser.
4. **Wire it up.**
   - In `src/ui/pages/Request.tsx`, replace `extractRequest(text)` with `await adaption.extract(text)`, and show a loading state.
   - Show `ex.extractor` ("adaption-remote" or "rules-v1") so users and judges can see which one ran. The page already shows the extractor name.
5. **Evaluate.**
   - Extend `scripts/eval-extraction.ts` to run the remote extractor too.
   - Report its P/R/F1, quantity accuracy and requirement accuracy against `rules-v1` on the test set and your participant set.
   - If it is worse, say so and keep the rules as the default.
