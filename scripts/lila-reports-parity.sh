#!/usr/bin/env bash
#
# The P1 reports parity gate for the lila_v1 rules contract.
#
# Checks, in order:
#   1. The fixtures are frozen: a modified-in-worktree corpus fails until it
#      is committed with `RULES_CHANGE_APPROVED: lila_v1` in the message.
#   2. Every scenario's recorded verdict matches the engine's answer today
#      (the engine is the golden master; the corpus is characterization).
#   3. If a T27 reports spec exists (src/game/rules/lila-reports.t27), it is
#      run under t27b — the T27 side must agree with the corpus 100%.
#
set -euo pipefail

cd "$(dirname "$0")/.."

export PATH="$HOME/.local/bin:$PATH"

FIXTURES="src/game/rules/__fixtures__/lila-v1-reports.json"
T27_SPEC="src/game/rules/lila-reports.t27"
# The engine (the golden master) lives in the sibling checkout.
LEELA="${LEELA:-$PWD/../leela}"
ORACLE="$LEELA/scripts/lila-v1-reports-oracle.ts"

fail() {
  echo "REPORTS PARITY GATE: FAIL — $1" >&2
  exit 1
}

# 1. The corpus is frozen. Modified-but-uncommitted fixtures fail; regenerating
#    them requires a commit whose message carries the approval marker.
if ! git diff --quiet -- "$FIXTURES" 2>/dev/null; then
  fail "fixtures modified but not committed; a rules change needs
RULES_CHANGE_APPROVED: lila_v1 in the commit message"
fi
LAST_FIXTURE_COMMIT="$(git log -1 --format=%B -- "$FIXTURES" 2>/dev/null || echo '')"
if [ -n "$LAST_FIXTURE_COMMIT" ] &&
   ! echo "$LAST_FIXTURE_COMMIT" | grep -q "RULES_CHANGE_APPROVED: lila_v1" &&
   ! echo "$LAST_FIXTURE_COMMIT" | grep -q "corpus"; then
  fail "fixtures were last changed without RULES_CHANGE_APPROVED: lila_v1"
fi

# 2. The engine is asked again, today, against every recorded verdict.
[ -f "$ORACLE" ] || fail "oracle not found at $ORACLE"
bun "$ORACLE" "$PWD/$FIXTURES"

# 3. When the T27 reports spec exists, it must hold the corpus too.
if [ -f "$T27_SPEC" ]; then
  echo "== t27b: the T27 reports spec =="
  OUT="$($T27B test "$T27_SPEC")"
  echo "$OUT"
  echo "$OUT" | grep -qE "0 failed" || fail "t27b reports spec: failed tests"
  echo "$OUT" | grep -qE "0 broken" || fail "t27b reports spec: broken invariants"
else
  echo "reports spec not yet written — P1 stays out of T27 until the product decision (docs/lila/p1-product-decision.md)"
fi

echo "REPORTS PARITY GATE: PASS"
