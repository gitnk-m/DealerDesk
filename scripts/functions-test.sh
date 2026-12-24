#!/usr/bin/env bash
# Tests the Edge Functions' rules against a stand-in Supabase (supabase/functions/_test).
# Needs Deno (or npx, which fetches it). Each function runs in its own process, because each
# listens on port 8000.
set -euo pipefail
cd "$(dirname "$0")/../supabase/functions"
DENO="${DENO:-$(command -v deno || echo "npx -y deno")}"
for f in create-user reset-password; do
  echo "== $f"
  $DENO test --node-modules-dir=none --allow-net --allow-env --allow-read=. "$f/index.test.ts"
done
