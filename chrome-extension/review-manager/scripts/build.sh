#!/usr/bin/env bash
# Produces dist/sanders-review-manager.zip (the installable / Web Store package).
set -e; cd "$(dirname "$0")/.."; node --test tests/core.test.mjs >/dev/null
mkdir -p dist && rm -f dist/*.zip
zip -rq dist/sanders-review-manager.zip manifest.json src dashboard icons docs/COMPLIANCE.md
echo "Built dist/sanders-review-manager.zip"
