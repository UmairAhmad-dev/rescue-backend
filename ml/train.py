import hashlib
import json
from datetime import datetime, timezone
from time import perf_counter

import joblib
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import classification_report, confusion_matrix, accuracy_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder
from sklearn.tree import DecisionTreeClassifier

from dataset import generate, ART, LABELS, ROOT, MISSING, SEED


def metrics(y, pred, latency=None):
    matrix = confusion_matrix(y, pred, labels=LABELS)
    report = classification_report(y, pred, labels=LABELS, output_dict=True, zero_division=0)
    present = [p for p in LABELS if p in set(y)]
    return dict(accuracy=accuracy_score(y, pred), classes={k: report[k] for k in LABELS},
                macro={m: np.mean([report[k][m] for k in present]) for m in ("precision", "recall", "f1-score")},
                matrix=matrix.tolist(), p1Recall=report["P1"]["recall"],
                under=int(np.triu(matrix, 1).sum()), medianMs=latency)


def benchmark(model, x, y):
    row = x.iloc[:1]
    model.predict(row)
    samples = []
    for _ in range(30):
        start = perf_counter()
        model.predict_proba(row)
        samples.append((perf_counter()-start)*1000)
    return metrics(y, model.predict(x), float(np.median(samples)))


def write_report(meta):
    folder = ROOT / "reports"
    folder.mkdir(exist_ok=True)
    (folder / "evaluation.json").write_text(json.dumps(meta, indent=2))
    lines = ["# Simulated rule imitation", "", meta["limitations"], "",
             "Selected " + meta["modelVersion"], "",
             "| Split | Model | Accuracy | Macro precision | Macro recall | Macro F1 | P1 recall | Under | Median ms |",
             "|---|---|---|---|---|---|---|---|---|"]
    for split in ("validation", "test"):
        for name, r in meta[split].items():
            m = r["macro"]
            latency = "-" if r["medianMs"] is None else f'{r["medianMs"]:.2f}'
            lines.append(f'|{split}|{name}|{r["accuracy"]:.4f}|{m["precision"]:.4f}|{m["recall"]:.4f}|'
                         f'{m["f1-score"]:.4f}|{r["p1Recall"]:.4f}|{r["under"]}|{latency}|')
    lines.extend(["", "Rows indicate rule labels and columns indicate predictions. See evaluation.json for per-class scores."])
    for name, result in meta["test"].items():
        chart = ['<svg xmlns="http://www.w3.org/2000/svg" width="340" height="220" font-family="Arial" text-anchor="middle">',
                 f'<text x="170" y="20">{name} / held-out predictions</text>']
        for i, label in enumerate(LABELS):
            chart.append(f'<text x="{105+i*90}" y="49">{label}</text><text x="30" y="{85+i*50}">{label}</text>')
            for j, count in enumerate(result["matrix"][i]):
                color = "#cff0eb" if i == j else "#ffd8d4" if count else "#edf2f6"
                chart.append(f'<rect x="{61+j*90}" y="{55+i*50}" width="88" height="48" fill="{color}"/>'
                             f'<text x="{105+j*90}" y="{85+i*50}">{count}</text>')
        file = name.replace(" ", "_")+".svg"
        (folder / file).write_text("".join(chart)+"</svg>")
        lines.append(f"![{name}]({file})")
    (folder / "evaluation.md").write_text("\n".join(lines)+"\n")
    print("\n".join(lines[:15]))


def train():
    data, meta = generate()
    path = ROOT / "data"
    path.mkdir(exist_ok=True)
    data.to_csv(path / "cases.csv", index=False)
    data[data.target.isna()].to_csv(path / "review.csv", index=False)
    cols = [q["code"] for q in meta["questions"]]
    categories = [q["options"]+[MISSING] for q in meta["questions"]]

    def split(name):
        rows = data[data.partition == name]
        return rows[cols], rows.target

    models = {
        "Decision Tree": DecisionTreeClassifier(max_depth=16, random_state=SEED),
        "Random Forest": RandomForestClassifier(n_estimators=80, max_depth=16, random_state=SEED),
        "Logistic Regression": LogisticRegression(max_iter=1000, C=10, random_state=SEED)
    }
    validation = {}
    for name, estimator in models.items():
        pipeline = make_pipeline(OneHotEncoder(categories=categories), estimator)
        models[name] = pipeline.fit(*split("train"))
        validation[name] = benchmark(pipeline, *split("validation"))

    def rank(name):
        r = validation[name]
        return (r["p1Recall"], -r["under"], r["macro"]["f1-score"],
                r["medianMs"] < 50, name == "Decision Tree", -r["medianMs"])

    winner = max(models, key=rank)
    test = {k: benchmark(v, *split("test")) for k, v in models.items()}
    test["Rule baseline"] = metrics(split("test")[1], data[data.partition=="test"].baseline)
    ART.mkdir(exist_ok=True)
    file = ART / "pipeline.joblib"
    joblib.dump(models[winner], file)
    digest = hashlib.sha256(file.read_bytes()).hexdigest()
    meta.update(modelName=winner, modelVersion=winner+"@sim1-"+digest[:10], sha256=digest,
                trained=datetime.now(timezone.utc).isoformat(), datasetVersion=meta["version"]+"-grid1",
                labels=dict(zip(LABELS, ["Critical", "Urgent", "Non-urgent"])), validation=validation, test=test,
                limitations="Synthetic rule labels only. No clinical validation. Validation macro averages exclude absent P3. Only one test P3. Rule baseline defines the target.")
    (ART / "metadata.json").write_text(json.dumps(meta, indent=2))
    write_report(meta)
    print(meta["distribution"], meta["review"], test[winner]["matrix"])


if __name__ == "__main__":
    train()
