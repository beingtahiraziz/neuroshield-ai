"""Shared fixtures for ml tests.

Trains a tiny sklearn-MLP model on a small synthetic subset once per
test session, into a temp dir — tests never depend on committed artefacts
(which are gitignored) and never touch the real registry.
"""
import pytest

import ml.model_utils as mu
from ml.data.generate_synthetic import generate
from ml.inference.engine import DetectionEngine
from ml.train import train


@pytest.fixture(scope="session")
def tiny_model_dir(tmp_path_factory):
    tmp = tmp_path_factory.mktemp("tiny-model")
    csv_path = generate(n=200, seed=123, out=tmp / "synthetic_flows.csv")
    original_registry = mu.REGISTRY_PATH
    mu.REGISTRY_PATH = tmp / "registry.json"
    try:
        train(csv_path=csv_path, backend="sklearn", out_dir=tmp, version="v0.0.0-test")
    finally:
        mu.REGISTRY_PATH = original_registry
    return tmp


@pytest.fixture(scope="session")
def tiny_engine(tiny_model_dir):
    engine = DetectionEngine(model_dir=tiny_model_dir)
    engine.load(model="dnn")
    return engine
