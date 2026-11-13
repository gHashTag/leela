/**
 * The versioned rules contract.
 *
 * `lila_v1` is the behaviour the engine ships today, frozen as the first
 * versioned ruleset: the board, the die, the gates, the jumps, the three-
 * sixes reset, the exact win on 68 — everything `lila.t27` holds and the P0
 * corpus pins.
 *
 * There is no `lila_v2`. One appears only after a product decision (see
 * docs/lila/p1-product-decision.md), and saved games always carry — and are
 * always replayed under — the version they were saved with.
 */

export const RULESET_VERSIONS = ['lila_v1'] as const

export type RulesetVersion = (typeof RULESET_VERSIONS)[number]

export const CURRENT_RULESET_VERSION: RulesetVersion = 'lila_v1'

/** The marker the T27 spec must carry to prove it speaks this version. */
export const SPEC_VERSION_MARKER = 'lila_v1'

/** The corpus this version froze. */
export const FIXTURE_CORPUS = {
  p0: 'src/game/rules/__fixtures__/lila-p0.json',
  reports: 'src/game/rules/__fixtures__/lila-v1-reports.json'
} as const
