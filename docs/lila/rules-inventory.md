# Leela rules inventory — what could become an executable T27 spec

Source of truth read: `/Users/playra/leela/packages/engine/src/`
(`board.ts`, `dice.ts`, `turn.ts`, `game.ts`, `rules.ts`, `rulesets.ts`,
`session.ts`, `stored.ts`). The unified engine was extracted verbatim from
the last shipped implementation, so these are the rules players already have.

## P0 — pure, formalisable now

| Area | Source | Input → output | Invariants to hold | Existing oracle |
|---|---|---|---|---|
| Board topology | `board.ts` | — → 72 plans, 8×9 rows alternating, win loka **68** (exact), start loka **6** | every plan 1..72 exactly once; win loka on the board | engine tests, `BOARD_ROWS` |
| Snakes | `board.ts` `SNAKES` (10 pairs) | head → tail (down) | head ≠ tail; tail < head; no chaining (a tail is never a head); heads distinct | engine tests |
| Arrows | `board.ts` `ARROWS` (10 pairs) | head → top (up) | head ≠ tail; tail > head; no chaining; heads distinct; heads disjoint from snake heads | engine tests |
| Die | `dice.ts` | seed → faces 1..6; resting face 6 | faces in [1,6]; `seededRoller(seed)` deterministic — same seed, same sequence | `dice.ts` tests |
| Turn gate | `turn.ts` | state → verdict | need a six to enter from loka 6-park; waiting player not gated; cannot roll when finished | `turn.ts` tests |
| Move resolution | `turn.ts`, `board.ts` | loka + face → destination | overshoot past 72 refused; win is **exact** on 68 (a throw past 68 that lands ≤72 is on the board, 68 wins only by exact arrival); snake/arrow applies after landing; three sixes in a row reset the run to its start | `turn.ts` tests |
| Three-sixes reset | `board.ts` `SIXES_TO_RESET` = 3 | last three faces → reset or continue | reset only on exactly three consecutive sixes | engine tests |

## P1 — formalisable after P0, needs state-model decisions

| Area | Source | Notes |
|---|---|---|
| Report gate | `turn.ts` (`owesReport`, `countsAsReport`) | text length thresholds come from the RuleSet — variant-dependent, still pure |
| Variants | `rulesets.ts`, `rules.ts` (`minReportChars`, `rerollOnRepeat`, `noRepeatRoller`) | T27 spec per variant or a rules parameter — decide before migrating |
| Score/history | `game.ts` (per-seat throw history, `pathOf`) | pure over stored state |

## Not in T27 — I/O and services

| Area | Source | Why not |
|---|---|---|
| Sessions, persistence | `session.ts`, `stored.ts`, bot `storage.ts` | clocks, disk, async stores |
| Multiplayer transport | bot realtime layer, mini app | WebSocket/Telegram — no ports in T27 |
| Auth, payments, push | elsewhere in the monorepo | services, not rules |
| Anti-cheat policy edge | server-side validation wrapper | the *rules* (legal move) are P1; the *enforcement* stays in the server |

## Known bugs the spec must encode, not fix

The spec is a specification of what ships. Two behavioural facts that look
like bugs are rules (recorded here so parity does not "correct" them):

1. **Win is exact on 68**, while the board runs to 72: a player can stand past
   the win loka. Overshoot is refused, not bounced.
2. **Snake at 72 → 51** exists although 68 wins first — reachable only by
   starting-state injection or variants, but it is part of the board the
   engine ships.
