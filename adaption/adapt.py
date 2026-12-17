"""
Adapt Relay's request-understanding dataset with Adaption Labs (Adaptive Data).

NOT RUN by the Relay build: it needs your Adaption account and may consume credits.
Calls used are from docs.adaptionlabs.ai (Adaptive Data quickstart and Python reference, read Dec 16 2026).
Check them against the current docs before running; the SDK may have changed.

    pip install adaption
    export ADAPTION_API_KEY=pt_live_...          # Settings > API keys in the Adaption app; never commit it
    python adaption/adapt.py                     # estimate only (prints credits), spends nothing
    python adaption/adapt.py --run               # actually runs the adaptation and downloads the result
"""
import sys
import time

from adaption import Adaption  # type: ignore

RUN = "--run" in sys.argv
client = Adaption()  # reads ADAPTION_API_KEY from the environment

dataset = client.datasets.upload_file("adaption/train.jsonl")
dataset_id = dataset.dataset_id
print("dataset:", dataset_id)

# wait for the import to finish (the docs poll get_status until row_count is set)
while True:
    status = client.datasets.get_status(dataset_id)
    if getattr(status, "status", None) == "failed":
        sys.exit("import failed")
    if getattr(status, "row_count", None):
        print("rows:", status.row_count)
        break
    time.sleep(3)

column_mapping = {"prompt": "prompt", "completion": "completion"}
job_specification = {"max_rows": 5000}

estimate = client.datasets.adapt(dataset_id, column_mapping=column_mapping, job_specification=job_specification, estimate=True)
print("estimated credits:", getattr(estimate, "estimated_credits_consumed", "?"))
if not RUN:
    print("Estimate only. Re-run with --run to adapt (consumes credits).")
    sys.exit(0)

run = client.datasets.adapt(dataset_id, column_mapping=column_mapping, job_specification=job_specification)
print("run:", run.run_id)
client.datasets.wait_for_completion(dataset_id, timeout=3600)
client.datasets.download(dataset_id, file_format="jsonl").write_to_file("adaption/adapted.jsonl")
print("downloaded adaption/adapted.jsonl — inspect it by hand before using it for anything.")
# Quality report: see client.datasets.get_evaluation(...) in the docs ("Evaluate dataset quality").
# Training a model from the adapted data is AutoScientist (client.autoscientist.create) — check its parameters in the docs.
