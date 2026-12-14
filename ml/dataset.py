import json
import subprocess
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parent
ART = ROOT / "artifacts"
SEED = 1122
LABELS = ["P1", "P2", "P3"]
MISSING = "<missing>"


def features(answers, questions):
    keys = [q["code"] for q in questions]
    if set(answers) - set(keys):
        raise ValueError("Unexpected feature")
    for q in questions:
        key = q["code"]
        if key in answers and (answers[key] not in q["options"] or
                               (q.get("when") and q["when"] != answers.get("accidentType"))):
            raise ValueError("Invalid or inapplicable answer")
    return {key: answers.get(key, MISSING) for key in keys}


def generate():
    source = json.loads(subprocess.check_output(["node", str(ROOT / "export.mjs")]))
    questions = source["questions"]
    rows = source.pop("rows")
    data = pd.DataFrame([features(row["answers"], questions) for row in rows])
    duplicates = int(data.duplicated().sum())
    if duplicates:
        raise ValueError("Enumeration must produce distinct groups")
    data["target"] = [r["target"] for r in rows]
    data["baseline"] = [r["baseline"] for r in rows]
    data["partition"] = "review"
    rng = np.random.default_rng(SEED)
    for label in LABELS:
        ids = rng.permutation(data.index[data.target == label])
        if len(ids) < 2:
            raise ValueError("Need training and test support")
        size = max(1, round(len(ids) * 0.2))
        data.loc[ids, "partition"] = "train"
        data.loc[ids[:size], "partition"] = "test"
        if len(ids) > 2:
            data.loc[ids[size:size*2], "partition"] = "validation"
    source.update(seed=SEED, unique=len(data), duplicates=duplicates,
                  matches=sorted({code for r in rows for code in r["matches"]}),
                  distribution=data.groupby("partition").target.value_counts().unstack(fill_value=0).to_dict("index"),
                  review=int(data.target.isna().sum()))
    return data, source
