# Leela ⇄ T27 parity plan

Goal: before a single line of production logic is replaced, the T27 spec must
**behave exactly like** the unified engine on a shared corpus of scenarios.
Divergence is a blocker, never an "improvement".

## What exists now (this branch)

`src/game/rules/lila.t27` — the P0 board slice: 72 plans, win loka 68 exact,
start 6, six faces, resting face, three-sixes reset, 10 snakes, 10 arrows —
9 tests + 5 invariants, **PASS on t27b (AArch64 JIT) and on t27c (Zig
reference)**. Two backends already agree on every verdict.

## Fixtures: how they are built

The engine's own tests are the oracle. Generation:

1. Seed the engine with a fixed seed table (`seededRoller(seed)`) and replay
   scripted throws; capture `(state, face, destination, reset?)` tuples.
2. Store them as fixtures in `src/game/rules/fixtures/` — JSON, one scenario
   per file, each carrying the seed, the throw list and the engine's answer.
3. The T27 side reads the same tuples: the spec grows pure functions
   (`destination(loka, face)`, `applyJump`, `resetRun`) whose results are
   asserted against the fixture values inside `test` blocks.
4. `t27b ts` emits the consts/functions as TypeScript so the same fixtures can
   also run against the emitted TS inside the engine's vitest suite — a third
   opinion for free.

## Coverage bar before any migration

| Slice | Fixtures needed | Bar |
|---|---|---|
| Board + jumps (this slice) | every snake head, every arrow head, every plain face 1..6 × spot lokas | **100% of jumps** + representative throws |
| Move resolution | scripted games from fixed seeds covering: entry, overshoot refusal, exact win on 68, three-sixes reset, snake/arrow chains | 1,000+ scenarios, 100% match |
| RNG contract | fixed seeds, face sequences compared face-by-face | 10,000 throws, bit-exact |
| Reports/score | variant table × length boundaries | all variants × all boundary lengths |

Anything less than 100% on a slice means the slice does not migrate.

## Cadence

- `t27b test` on every spec edit (fast, local, JIT).
- `t27c test-report` as the reference opinion on every edit.
- `t27b corpus specs/game/rules --reference <t27c> --blockers` once more than
  one spec file exists — per-file blockers and reference disagreements.
- Engine vitest suite stays the source of truth for the fixtures themselves.

## Migration order (each slice only after its parity bar is green)

1. Board + jumps (this slice, extended to 100% jump coverage).
2. Move resolution + win/reset rules.
3. RNG contract (seed → sequence).
4. Reports/score per variant.
5. Multiplayer move-validator rules.
6. Codegen: `t27c` → Rust/Zig for the server wrapper; `t27b` native AArch64
   remains an optional benchmark, never a production dependency.

## Hard rules

- Divergence is a blocker; the engine wins until the divergence is understood.
- No deletion of engine code before a slice's replacement is green on the full
  fixture corpus.
- No I/O (HTTP, DB, auth, payments) enters the spec.
- Payments stay frozen on `leela-ai-streaming-vedic`; this work lives on
  `feat/lila-t27-spec`.
