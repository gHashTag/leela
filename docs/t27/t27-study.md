; docs/t27 — study notes for adopting T27 for the Leela rules
;
; Everything here was verified on this machine on 2026-11-13 against the
; installed toolchain (t27b and t27c in ~/.local/bin) and a real corpus spec
; (~/turbobaby-user-bot/specs/agents/turbobaby.t27) that compiles and passes
; under `t27b test`.

# T27 / T27B — what it is, how to run it, what it cannot do

## The two tools

| Tool | What it does |
|---|---|
| `t27c` | The reference/bootstrap compiler and its service layer: `parse` (AST), `path`, `gates`, `battery`, Verilog generation, silicon runs. It is the *reference* for test verdicts. |
| `t27b` | The baseline native backend: AArch64 JIT test runner, `test`/`build`/`asm`/`verilog`/`ts`/`corpus`. It also carries its own IR interpreter, and every JIT result is checked against it (`mismatch` = `jit_interp_mismatch`). It is a baseline compiler, not an optimiser: no compile-time metaprogramming (`--unroll` is absent). |

## Commands that matter for this work

```sh
t27b test  <file.t27> [--overflow trap|wrap] [--blockers] [--time]
t27b build <file.t27> -o out.o        # --elf (aarch64 Linux) | --macho (arm64 macOS)
t27b asm   <file.t27>
t27b ts    <file.t27>                 # consts, scalar fns and tests as TypeScript
t27b corpus <dir> --blockers --reference <t27c>   # whole-tree parity report
```

- `t27b test` prints `PASS <test>` per test and
  `<module>: N passed, M failed, K total` plus an invariants line
  (`invariants N held, 0 broken, 0 not checked`).
- `--blockers` lists every construct `t27b` does not support yet — run it on a
  new spec before designing around an imagined limitation.
- `t27b corpus --reference <t27c>` runs both backends over a directory and
  reports `reference_disagree` per test verdict — the differential contour a
  parity harness needs at the tool level.

## Language surface (verified by reading and running real specs)

- `module <name>;` — one module per file.
- `pub const NAME : <type> = value;` — typed constants; `str`, `u32`, `bool`,
  fixed arrays `[N]str`, `[N]u32`, array literals.
- `test <snake_name> { assert <expr>; ... }` — named tests; every assert is a
  boolean expression over consts and functions.
- `invariant <snake_name> assert <expr>` — module-level facts that must hold
  after every change (reported separately from tests).
- `pub fn` for scalar functions (the `ts` emitter documents "consts, scalar
  fns and tests" as the surface t27b covers).
- Comments: `;` and `//`.

## Verified behaviour on this machine

`cd ~/turbobaby-user-bot && t27b test specs/agents/turbobaby.t27`:
7 tests + 2 invariants, all PASS, exit path clean. The spec uses `str` and
`[N]str` consts, array indexing, `assert` on equality and `.len`.

## Constraints and risks for the Leela rules

- **No runtime data structures observed in t27b's covered surface** (no
  hash-maps, no strings-as-keys): the snake/arrow tables must be expressed as
  **fixed arrays** — head→tail pairs — not `Record<number, number>`.
- **Loops over arrays**: not confirmed in t27b's covered surface; the corpus
  spec keeps its invariants loop-free (`.len` and discrete indices). The first
  Leela spec therefore asserts tables by explicit entries and lengths;
  `--blockers` decides how far full universal invariants (every square) can
  go, and `t27c`'s reference run covers the rest.
- **Pure rules only.** t27b has no HTTP, DB, auth, timers, or persistence.
  Randomness enters as a *seed value*, never `Math.random()` — the engine's
  `seededRoller(seed)` contract is the boundary.

## What fits T27 and what never will

| Area | In T27? |
|---|---|
| Board topology, snakes, arrows, periods | Yes — pure consts and tables |
| Move legality, three-sixes reset, win condition | Yes — pure functions of state |
| Score/report formulas | Yes — pure arithmetic over state |
| RNG **contract** (seed → sequence, determinism) | Yes — the sequence function |
| Session persistence, reconnect timers | No — I/O and clocks stay outside |
| Multiplayer transport, auth, anti-cheat policy | No — validation *rules* could, the transport never |
| Payments, push | No — frozen, and out of scope for a rules spec |
