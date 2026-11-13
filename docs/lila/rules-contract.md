# The Leela rules contract

What each rule IS, where it lives, and whether it may change. Any change to a
**Frozen** row requires: a new order, an update to `lila.t27`, regenerated
fixtures, a green dual-backend run (`scripts/lila-t27-parity.sh`), and a
separate changelog entry.

| Rule | Contract | Source | Status |
|---|---|---|---|
| Win | Exact arrival on loka 68 only; the board continues to 72; overshoot past 72 is refused | `packages/engine/src/board.ts`, `turn.ts` | **Frozen** |
| Snake 72 → 51 | Mandatory board fact, reachable only by injected/variant states | `board.ts` | **Frozen** |
| Three sixes | Third consecutive six resets the run to its start | `board.ts` | **Frozen** |
| Dice | Faces 1–6; a six enters the game from the park; the resting face is 6 | `board.ts`, `dice.ts` | **Frozen** |
| Gates | The parked or finished player is refused on any face but six; a won player cannot re-enter | `game.ts` | **Frozen** |
| Snakes / arrows | 10 snakes down, 10 arrows up; no chaining; heads disjoint | `board.ts` | **Frozen** |
| Start | The first six parks the player at loka 6 | `board.ts` | **Frozen** |
| Score / reports | Text-length thresholds and the report gate, per variant | `rulesets.ts`, `turn.ts` | Draft |

## P1 — contract or product change?

Before reports, score and variants are formalised into `.t27`, three questions
decide their fate:

1. **Are the report thresholds a compatibility contract or a product choice?**
   The published app demanded 100 characters while `classic` accepts none —
   the thresholds are per-variant (`legacy-mobile`, `online`, `classic`). If
   they are compatibility, each variant is frozen with its own fixtures; if
   product choice, the numbers may change but only in a new ruleset version.
2. **Must historical games keep scoring under their old rules?** Saved games
   carry their `RuleSet` (`game-store.ts` replays with the stored variant). If
   yes, the spec needs versioned rulesets (`lila_v1`, `lila_v2`, …) and parity
   fixtures per version.
3. **How is match state serialised for reconnect?** The reconnect state model
   (what T27 must reproduce on resume: loka, consecutive sixes, run start)
   needs an owner decision before `applyMove`-level parity is written.

Decision owner: product. Until decided, these stay **Draft** and outside the
spec.

## Migration gate

Push/merge of `feat/lila-t27-spec` requires: `scripts/lila-t27-parity.sh`
green (no failed tests, no broken or unchecked invariants, no blockers, no
reference disagreement), the fixture corpus at 100% for the slice, and the
payments freeze untouched.
