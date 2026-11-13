# P1 product decision — REQUIRED before reports/score/variants enter T27

Nothing in this file changes the rules. It records the three decisions the
migration cannot proceed without, who owns each, and what follows from each
answer.

## Decision 1 — Score / history: compatibility contract or product change?

| Answer | Consequence |
|---|---|
| **Compat** | Score and history are frozen into `lila_v1` exactly as the engine computes them today; parity fixtures are generated first, then the `.t27` spec. |
| **Change** | A `lila_v2` ruleset is created; score/history live there; `lila_v1` keeps the old arithmetic for saved games. |

Owner: product.

## Decision 2 — Historical games

| Answer | Consequence |
|---|---|
| **Keep** | Saved games replay under the ruleset version they were saved with; the state model carries `rulesetVersion`. |
| **Migrate** | A migration step re-scores or re-validates old games under the new version; needs an explicit migration spec and fixtures. |
| **Mark legacy** | Old games stay playable but labelled legacy; no migration, no new-rule application. |

Owner: product + engineering.

## Decision 3 — Versioning scheme

| Answer | Consequence |
|---|---|
| **`lila_v1` only** | One frozen ruleset; any change re-opens the freeze. |
| **`lila_v1` + `lila_v2`** | Two rulesets in parallel: the state model and the API carry the version, `RULESET_VERSIONS` grows, fixtures split per version. |

Owner: product + engineering.

## Status

- [ ] Decision 1 answered: ______ (date: ______)
- [ ] Decision 2 answered: ______ (date: ______)
- [ ] Decision 3 answered: ______ (date: ______)

Until all three are answered, reports, score and variants stay **Draft** in
`docs/lila/rules-contract.md` and stay out of `.t27`.
