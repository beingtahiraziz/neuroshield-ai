# Contributing to NeuroShield AI

## Rules

1. Never attack a network you do not own. All attack code runs only inside
   the isolated sandbox (`172.30.0.0/24`, internal). `safety.py` enforces this.
2. No secrets in code, commits, or issues. Use `.env` locally; `.env.example` only.
3. No fake results. Do not commit metrics, screenshots, or test claims that
   were not actually measured. Mark unfinished work as skeleton / Phase 5.
4. Small, focused commits with meaningful messages, e.g.
   `feat(backend): add flow list endpoint`.
5. Run `make lint` and `make test-backend` before opening a PR.
6. `main` stays runnable. Feature work goes on a branch, e.g. `feat/soc-dashboard`.

## Workflow

- Pick a task, create a branch, implement + test, open a PR, get review.
- Update `docs/` when architecture, API, or setup changes.
- Update `CHANGELOG.md` under `[Unreleased]` for user-visible changes.

## Team

- Tahir Aziz — research, sandbox, dashboard & integration (lead, per proposal)
- Muhammad Sohail — attack generator, AI detection engine (lead, per proposal)
- Supervisor: Dr. Arif Mehmood

Note: the FYP report Ch. 5 swaps some lead roles. The table above follows the
proposal; reconcile it once with the supervisor before the final report.
