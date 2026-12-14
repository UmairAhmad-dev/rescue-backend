import hashlib
import json
from contextlib import asynccontextmanager
from time import perf_counter
from typing import Literal

import joblib
import pandas as pd
from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field

from dataset import ART, features, LABELS


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    answers: dict[str, str] = Field(max_length=6)
    ruleVersion: str


class Info(BaseModel):
    modelVersion: str
    modelName: str
    datasetVersion: str
    limitations: str
    trained: str


class Health(BaseModel):
    status: Literal["ready", "unavailable"]


class Prediction(BaseModel):
    status: Literal["predicted"]
    priority: Literal["P1", "P2", "P3"]
    modelVersion: str
    probabilities: dict[str, float]
    inferenceMs: float


def load(directory):
    meta = json.loads((directory / "metadata.json").read_text())
    file = directory / "pipeline.joblib"
    if hashlib.sha256(file.read_bytes()).hexdigest() != meta["sha256"]:
        raise ValueError("Model checksum mismatch")
    Info.model_validate(meta)
    # Only locally trained artifacts are trusted. Never accept uploads or paths from callers.
    pipeline = joblib.load(file)
    if list(pipeline.classes_) != LABELS:
        raise ValueError("Unexpected classes")
    pipeline.predict_proba(pd.DataFrame([features({}, meta["questions"])]))
    return meta, pipeline


@asynccontextmanager
async def lifespan(app):
    try:
        app.state.model = load(ART)
    except Exception:
        app.state.model = None
    yield


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


@app.exception_handler(RequestValidationError)
async def invalid(_: Request, __: RequestValidationError):
    return JSONResponse({"detail": "Invalid request"}, status_code=422)


def model():
    if app.state.model is None:
        raise HTTPException(503, "Model unavailable")
    return app.state.model


@app.get("/health")
def health() -> Health:
    return Health(status="ready" if app.state.model else "unavailable")


@app.get("/model/info")
def info() -> Info:
    return Info.model_validate(model()[0])


@app.post("/predict")
def predict(body: Input) -> Prediction:
    meta, classifier = model()
    start = perf_counter()
    if body.ruleVersion != meta["version"]:
        raise HTTPException(422, "Unsupported questionnaire")
    try:
        row = features(body.answers, meta["questions"])
    except ValueError:
        raise HTTPException(422, "Invalid features") from None
    probabilities = classifier.predict_proba(pd.DataFrame([row]))[0]
    return Prediction(status="predicted", priority=LABELS[probabilities.argmax()],
                      modelVersion=meta["modelVersion"], probabilities=dict(zip(LABELS, probabilities)),
                      inferenceMs=(perf_counter()-start)*1000)
