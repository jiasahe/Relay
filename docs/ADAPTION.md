# Adaption Labs: status and exact steps to finish

**Status (Dec 16 2026): prepared, not connected, not tested.** No Adaption account, key or credits were used to build Relay. Every request in the demo and in the live server is read by the offline rules reader (`rules-v1`). The app says this in Settings. Do not claim the integration works until you have run steps 3–6 and recorded the results.

## Release check

The evening build had no API key in the working environment. No data was sent to Adaption and no paid job was run. Leave it off for the demo. The Settings indicator reports configuration only. A successful remote evaluation needs a nonzero `remoteAnswered` count, the model identifier, comparison to the local reader and disclosure of fallbacks. The evaluation merges valid answers with local extraction, so report the result as a hybrid system.

Check provider privacy terms and costs before any upload or inference. The estimate script uploads the dataset before requesting the estimate. Keep the optional integration separate from tonight’s release unless you independently verify provider requirements, authorize the cost and test it.

## What Adaption offers (from docs.adaptionlabs.ai, read Dec 16 2026)

- **Adaptive Data.** You upload a dataset (`.csv`, `.json`, `.jsonl`, `.parquet`), map its columns (`prompt`, `completion`, `chat`, `context`), and run `adapt` to improve it. You can ask for a credit estimate first, then download the result.
  - Python SDK: `pip install adaption`, `from adaption import Adaption`.
  - Upload and status: `client.datasets.upload_file(path)`, `client.datasets.get_status(id)`.
  - Adapt: `client.datasets.adapt(id, column_mapping=…, job_specification=…, estimate=True)`.
  - Wait and download: `client.datasets.wait_for_completion(id)`, `client.datasets.download(id, file_format="jsonl")`. Quality report: `client.datasets.get_evaluation`.
- **AutoScientist.** Trains a model adapted to a goal from your data (`client.autoscientist.create/get/download`).
- **Hosted inference.** An OpenAI-compatible Chat Completions endpoint, `POST /api/v1/chat/completions` (`client.chat.completions.create`), and a Responses API. Model ids come from `GET /models`.
- **Keys.** Sign in at adaptionlabs.ai, then Settings › API keys. Keys look like `pt_live_…` and are shown once. The SDK reads `ADAPTION_API_KEY`.
- **Credits.** `adapt(..., estimate=True)` returns `estimated_credits_consumed`. Plans named in the FAQ are Free, Builder and Enterprise. Prices and how to buy credits were **not stated** in the pages read.
- **Not stated in the pages read:** the default base URL, the raw-HTTP auth header (Relay's proxy assumes `Authorization: Bearer`), and which hosted models are available. Check these first.

## What is in this repository

| Piece | File | State |
|---|---|---|
| Training data | `scripts/adaption-dataset.ts` → `adaption/train.jsonl` | Built: 20 synthetic, hand-labelled, **redacted** rows from `data/extraction/dev.jsonl`. The test split is held out. |
| Adaptation script | `adaption/adapt.py` | Written from the docs, **never run**. By default it only prints a credit estimate. `--run` spends credits. |
| Server proxy | `server/extract-proxy.ts` (`POST /api/extract`) | Inactive unless `ADAPTION_API_KEY` and `ADAPTION_ENDPOINT` are set. The key stays on the server and only redacted text is sent. Uses the same instruction as the training file. |
| Validation and fallback | `src/engine/adapters/adaption.ts` (`sanitizeRemote`, `mergeRemote`, `extractVia`) | Unit-tested **without the network** (`tests/engine/adaption.test.ts`): redaction, timeout, malformed answers, unknown ids, fallback to `rules-v1`. |
| UI | Request page (live mode); Settings status line | Uses the proxy only if the server reports it is configured. The page shows which reader ran. |
| Evaluation | `scripts/eval-adaption.ts` → `bench/results/extraction-adaption.json` | Refuses to run (exit 2) without credentials. It scores the remote reader exactly like `rules-v1` on the same held-out test set. |

## Steps (you do these: they need your account and may cost credits)

1. **Add your own examples.** For a broader evaluation, write 30 or more request examples in your own words, in English and Spanish, in `data/extraction/dev.jsonl`, using the same format. Never use real people's details. Then run:
   ```bash
   npx tsx scripts/adaption-dataset.ts
   ```
2. **Create a key.** Sign in at adaptionlabs.ai and go to Settings › API keys. Keep the key in your shell or in a password manager, never in the repository.
   ```bash
   export ADAPTION_API_KEY=pt_live_...
   ```
3. **Request an estimate only after reviewing upload terms and cost.**
   ```bash
   pip install adaption
   ```
   ```bash
   python adaption/adapt.py
   ```
   Read the credit estimate. Only continue if you accept it.
4. **Adapt.**
   ```bash
   python adaption/adapt.py --run
   ```
   Inspect `adaption/adapted.jsonl` by hand. To train a model on it, follow the AutoScientist pages, or pick a hosted model from `GET /models`.
5. **Point the server at the model.** Set these in the server's environment, never in the browser build:
   - `ADAPTION_ENDPOINT` = the full chat-completions URL from the docs (`https://<base>/api/v1/chat/completions`)
   - `ADAPTION_MODEL` = the model id
   - `ADAPTION_JSON_MODE=1`, if structured output works for that model

   Restart the server. `GET /api/health` then reports `"adaption": true`, and Settings says so.
6. **Evaluate.**
   ```bash
   npx tsx scripts/eval-adaption.ts
   ```
   Compare the remote reader with `rules-v1`: F1 98.6%, quantity 91.4% on the synthetic test set, which `rules-v1` was written against. Put **both** numbers in `BENCHMARKS.md`. If the remote reader is worse or slower, keep `rules-v1` as the default and say so.
7. **Privacy check.** Confirm in the provider's terms whether request text sent for inference is stored or used for training, and write it down in `SUBMISSION.md`. Relay only ever sends the redacted text, but redaction is rule-based and not a guarantee (see `SECURITY.md`).

## Why the rules reader stays the default

It runs offline on the phone, costs nothing, and has known, tested failure cases. It is also explainable: each need shows the words it came from. The rules reader was tuned on these same synthetic sets, so its 98.6% F1 is optimistic. A trained model may do better on real, messy requests, but that has to be measured, not assumed.
