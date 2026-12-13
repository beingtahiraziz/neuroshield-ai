# ML — NeuroShield AI

- `features/schema_78.json` — canonical 78-feature CICIDS2017 schema (Appendix A.6).
- `preprocessing.py` — cleaning, StandardScaler, class weights (Phase 5).
- `train.py` / `evaluate.py` — DNN training + held-out evaluation (Phase 5).
- `baseline_random_forest.py` — comparison baseline (Phase 5).
- `explain.py` — per-flow feature contributions (Phase 5).
- `inference/engine.py` — loads model + scaler + encoder, scores flows (Phase 5).
- `models/registry.json` — model versions + *measured* metrics only. No binaries here.

Training data (CICIDS2017) is never committed. See `data/README.md`.
The report's 99.23% / 0.992 claim is a claim to reproduce, not a result.
