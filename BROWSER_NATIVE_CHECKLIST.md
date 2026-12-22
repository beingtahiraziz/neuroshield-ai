# Browser-native implementation checklist

- [x] Audit current Next.js/FastAPI split, model export, Git/Vercel setup.
- [x] Inspect alternate Sentrion reference. ThemeForest preview blocked by verification.
- [x] Build a standalone Cyber Lab with no account, API key or backend requirement.
- [x] Run the exported trained MLP in a browser worker; verify against Python output.
- [x] Implement safe scenario replay, local imports, analysis, alerts, history and exports.
- [x] Redesign the public landing page around the working browser experience.
- [x] Verify desktop and mobile layouts, all scenario choices, production build and tests.
- [x] Verify deployed model replay on the production Vercel alias; CI and security passed.
- [x] Deploy and verify the virtual target state illustration (`cf8e165`).
- [x] Build and locally verify a dedicated Attack theater with distinct graphics for every model class.
- [ ] Deploy the Attack theater after a new push authorization, then verify the live workflow.
- [ ] Commit and deploy after review of the complete change set and push authorization.

The existing backend remains optional research/demo infrastructure. The browser lab must not present synthetic replay as captured traffic or heuristic output as a neural prediction.
