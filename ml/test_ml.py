import unittest
from unittest.mock import patch

import pandas as pd
from fastapi.testclient import TestClient

import api
from dataset import generate, features, LABELS, ART


class SimulationTests(unittest.TestCase):
    def test_reproducible_disjoint_groups(self):
        data, meta = generate()
        self.assertTrue(data.equals(generate()[0]))
        keys = [q["code"] for q in meta["questions"]]
        self.assertFalse(data.duplicated(keys).any())
        self.assertEqual(set(meta["matches"]), {f"R{i}" for i in range(1, 13)})
        self.assertEqual(set(data[data.partition=="train"].target), set(LABELS))
        self.assertEqual(set(data[data.partition=="test"].target), set(LABELS))
        self.assertTrue(data[data.partition=="review"].target.isna().all())
        self.assertEqual(list(api.load(ART)[1].feature_names_in_), keys)

    def test_inference_matches_pipeline(self):
        meta, model = api.load(ART)
        with TestClient(api.app) as client:
            self.assertEqual(client.get("/health").json()["status"], "ready")
            self.assertEqual(client.get("/model/info").json()["modelVersion"], meta["modelVersion"])
            for answers in [{}, {"conscious":"unknown"}, {"breathing":"absent"},
                            {"accidentType":"road accident", "canMove":"no"}]:
                body = {"answers":answers, "ruleVersion":meta["version"]}
                result = client.post("/predict", json=body).json()
                row = pd.DataFrame([features(answers, meta["questions"])])
                self.assertEqual(result["priority"], model.predict(row)[0])
                self.assertAlmostEqual(sum(result["probabilities"].values()), 1)
                self.assertGreaterEqual(result["inferenceMs"], 0)

    def test_invalid(self):
        with TestClient(api.app) as client:
            for answers in [{"severity":"P1"}, {"conscious":"sometimes"}, {"canMove":"yes"}, {"bleeding":1}]:
                response = client.post("/predict", json={"answers":answers,"ruleVersion":"srs-prototype-1"})
                self.assertEqual(response.status_code, 422)
            self.assertEqual(client.post("/predict",json={"answers":{},"ruleVersion":"unknown"}).status_code,422)

    def test_missing_artifact(self):
        with patch.object(api, "ART", ART / "missing-test-artifact"), TestClient(api.app) as client:
            self.assertEqual(client.get("/health").json()["status"], "unavailable")
            self.assertEqual(client.get("/model/info").status_code,503)
            self.assertEqual(client.post("/predict",json={"answers":{},"ruleVersion":"v1"}).status_code,503)
