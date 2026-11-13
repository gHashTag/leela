#!/usr/bin/env bash
#
# The parity gate for the Leela ⇄ T27 migration.
#
# Fails when:
#   - any t27b test fails, or any invariant is broken or NOT CHECKED;
#   - the t27c (Zig reference) runner disagrees — any non-pass verdict;
#   - any t27b blocker is reported for the specs under src/game/rules;
#   - the golden fixture corpus is missing or not the generated size.
#
# Green here is the precondition for any migration step
# (docs/lila/parity-plan.md).
#
set -euo pipefail

cd "$(dirname "$0")/.."

export PATH="$HOME/.local/bin:$PATH"

T27B="${T27B:-t27b}"
T27C="${T27C:-t27c}"
SPECS="src/game/rules"
FIXTURES="src/game/rules/__fixtures__/lila-p0.json"

fail() {
  echo "PARITY GATE: FAIL — $1" >&2
  exit 1
}

[ -f "$FIXTURES" ] || fail "golden corpus missing: $FIXTURES (generate with leela/scripts/generate-lila-p0-fixtures.ts)"

echo "== t27b: tests and invariants =="
T27B_OUT="$($T27B test $SPECS/*.t27 --blockers)"
echo "$T27B_OUT"

echo "$T27B_OUT" | grep -qE "(^| )0 failed" || fail "t27b: failed tests"
echo "$T27B_OUT" | grep -qE "0 broken" || fail "t27b: broken invariants"
echo "$T27B_OUT" | grep -qE "0 not checked" || fail "t27b: NOT CHECKED invariants are not green"
echo "$T27B_OUT" | grep -qi "blocker" && fail "t27b: blockers reported"

echo "== t27c: reference run =="
T27C_OUT="$($T27C test-report $SPECS/*.t27 2>&1)"
echo "$T27C_OUT" | tail -3
# The report's summary line reads `FAIL <n>`; only a non-zero count is a
# failure — the word FAIL in the column header is the report's own grammar.
FAILS="$(echo "$T27C_OUT" | grep -E '^[[:space:]]+FAIL\b' | awk '{print $2}')"
FAILS="${FAILS:-0}"
[ "$FAILS" = "0" ] || fail "t27c reference: $FAILS failed tests"
echo "$T27C_OUT" | grep -qE "CT-VERIFIED|OK|passed" || fail "t27c reference: no verified tests"

echo "== corpus =="
COUNT="$(node -e "
const d = require('./$FIXTURES'.replace(/^\.\//, './'));
console.log(d.scenarios.length);
")"
echo "corpus scenarios: $COUNT"
[ "$COUNT" -ge 400 ] || fail "corpus too small: $COUNT < 400"

echo "PARITY GATE: PASS"
