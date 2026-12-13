#!/usr/bin/env bash
set -euo pipefail
# Reset the sandbox: asks for confirmation, then tears it down and recreates it.
read -r -p "Reset the NeuroShield sandbox? This destroys sandbox containers and captures. [y/N] " ans
case "$ans" in [yY]) ;; *) echo "Aborted."; exit 0;; esac
docker compose -f sandbox/docker-compose.sandbox.yml down -v
docker compose -f sandbox/docker-compose.sandbox.yml up -d
echo "Sandbox reset."
