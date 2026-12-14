# Module 9 · Simulated advisory classifier

Run from rescue-backend in PowerShell with Python 3.11 and Node 22. Build before generating cases to pick up the current questionnaire. Use a new rule version and retrain after any rule or schema edit.

```powershell
npm.cmd run build
Set-Location ml
uv venv --python 3.11 .venv
uv pip install -r requirements.txt
.\.venv\Scripts\python.exe train.py
.\.venv\Scripts\python.exe -m unittest -v
.\.venv\Scripts\python.exe -m uvicorn api:app --host 127.0.0.1 --port 8001
```

The venv setup is only needed once. Restart Uvicorn after retraining. In separate terminals run npm run dev from rescue-backend and from rescue-web/apps/admin-dashboard. Express defaults to TRIAGE_ML_URL=http://127.0.0.1:8001. Match the port if changing it. Use the existing simulation dispatcher sign-in. Refresh an incident to update the service check. Stop Uvicorn and submit a new assessment to verify fallback. Previously stored predictions stay visible.

## Data and evaluation

export.mjs enumerates each valid questionnaire combination exactly once, including omitted and explicitly unknown answers. Mobility is applicable only for road accidents and sweating only for chest pain. The four unconditional dimensions including omissions and conditional expansion yield 4 × 5 × 4 × (15 + 3 + 3) = 1,680 combinations. Repeating them to reach 10,000 would add no information. No patient data or database access is used.

The TypeScript engine validates and labels each case. R1–R11 winners supply targets using the existing precedence, including decisive incomplete answers. R12-only cases have no target and appear separately in data/review.csv. data/cases.csv contains the complete enumeration. The baseline is a circular reference because it generates the labels. Neither prevalence nor accuracy estimates transfer to patients.

Python rejects duplicates before splitting unique groups by class with NumPy seed 1122. Approximately 60/20/20 train/validation/test. The two P3 groups split one for training and one for test. Validation has no P3 support. Macro metrics cover classes present in each split. Zero-support class scores use zero by convention. The single P3 test outcome cannot estimate minority-class performance. The six categorical columns alone enter the pipeline. Missing is a distinct sentinel, unknown remains an option. Encoding categories come from the predefined questionnaire. No fitted test statistics, rule codes, priorities or decisions enter the features.

The selection order is validation P1 recall, fewer under-triage errors, macro F1, median latency below 50 ms, tree simplicity, then lower latency. Only after selecting are fixed pipelines measured on the reserved split. Timing uses 30 warm single-row pipeline calls, excluding HTTP and database cost. Under-triage counts P1→P2, P1→P3 and P2→P3. See [evaluation tables and matrices](reports/evaluation.md) and [full metrics](reports/evaluation.json). Results measure agreement with simulated prototype labels only. Rescue 1122 review remains pending.

## Internal contract

GET /health returns readiness. GET /model/info reports identity and training metadata. POST /predict accepts ruleVersion and answers only. It returns status, priority, modelVersion, probabilities and inferenceMs. The class scores are uncalibrated model estimates. The browser uses Express exclusively. Bind only to loopback and do not publish the service. Only load artifacts generated locally. The digest detects accidental mismatches and cannot authenticate an untrusted joblib file.

Express evaluates rules first and limits prediction to 150 ms within the documented 300 ms target. This is a timeout budget, not an end-to-end guarantee. Invalid responses, incompatible versions, timeouts or missing artifacts leave the rule result intact. Model name and revision share modelVersion. modelSeverity stores the original prediction. Null fields mean no advisory recorded, including pre-ML history. No migration or change to the human decision endpoint is required. A disagreement always requires dispatcher review. R12 keeps the provisional P2 review path even if the classifier suggests P3. No autonomous dispatch, rejection or diagnosis.
