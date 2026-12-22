import nextVitals from "eslint-config-next/core-web-vitals";

// Dashboard providers intentionally reconcile asynchronously fetched API
// records into local state in effects. Keep the React Hooks compiler rule
// disabled until those effects are refactored into an external store.
const config = [
  ...nextVitals,
  {
    rules: {
      "react-hooks/set-state-in-effect": "off",
    },
  },
];

export default config;
