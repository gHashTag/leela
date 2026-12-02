# MOVE STATES REGISTRY — LeelaPlan In-Game Move Animations

**Purpose:** Full registry of all game-state change points and desired animation spec, for owner approval before any animation code is written.

**Constraints (from owner design principles):**
- Animations must be **inside the game, not video inserts**
- Short (usually 120–350 ms)
- Smooth: `ease-out` for appearance, `ease-in-out` for movement
- Readable (player always understands what happened and whose turn it is)
- Unobtrusive (don't block input longer than needed)
- Consistent (unified colors/durations/easing/feedback)
- Performant (transform/opacity instead of layout animations, no needless repaints)
- If the stack cannot support some animation type → mark `BLOCKED` honestly with the reason, never fake it

**Game stack:** `apps/webgl` — Three.js based WebGL build, client source in `~/leela/apps/webgl/src/`. Engine in `~/leela/packages/engine/src/`.

**Summary of game:** Dice-driven snakes-and-ladders board game with 72 plans (lokas). Players start waiting on WIN_LOKA (68). Roll 1–6, move token along ARROWS, snakes send player down, arrows send player up. Three consecutive sixes reset the player to `position_before_three_sixes`. Landing exactly on 68 wins. Overshoot is refused (player stays put).

---

## STATE REGISTRY

| State | Trigger | Current Behavior | Desired Animation | Duration (ms) | Easing | Sound Cue | Fallback |
|---|---|---|---|---|---|---|---|
| **WAITING_TO_ENTER** | Player on `WIN_LOKA` with `is_finished=true`, bot sends `/start` or player taps "Roll Die" | Player sits on 68, no movement; UI shows "Wait for a six to enter" | Fade-in token from center with `ease-out`, gentle pop; token rests on START_LOKA (6) | 250 | `ease-out` | Soft chime (like a die roll start) | Instant teleport to START_LOKA (if reduced-motion) |
| **ENTER_GAME** | Six is rolled from `WIN_LOKA` (roll = 6, `mayEnter=true`) | Token appears on START_LOKA (6); direction set to `step 🚶🏼` | Token slides onto square 6 from below with `ease-out`, scales slightly on arrival | 300 | `ease-out` | Die-roll click, then gentle whoosh | Instant placement on 6 |
| **STEP_FORWARD** | Normal roll (1–6) from active loka, direction is `step 🚶🏼` | Player moves forward the number of squares shown | Token hops forward one square at a time, each hop with `ease-in-out`, small jump motion; intermediate cells for snakes/arrows shown | 120 per hop (code today: 260 ms/hop, `HOP_MS` main.ts:237); six-roll walk = 720 ms total | `ease-in-out` per hop | Subtle whoosh per hop | Single teleport if performance constraint |
| **ARROW_LAUNCH** | Land on an arrow key (ARROWS[newLoka] defined), direction `arrow 🏹` | Player lifted to arrow target square | Token is "caught" by arrow graphic, then launched upward/forward to target square with trail; scale animation up→down on landing | 350 | `cubic-bezier(0.4, 0, 0.2, 1)` | Whoosh + subtle "whoop" | Fade-out/in at target square |
| **SNAKE_SLIDE** | Land on a snake key (SNAKES[newLoka] defined), direction `snake 🐍` | Player slides down to snake tail | Token slides head-first onto snake head, then glides down to tail square with `ease-in`; squash/stretch on slide | 300 | `ease-in` | Gulping sound + slide whistle | Fade to target square |
| **THREE_SIXES_RESET** | Third consecutive six rolled, `threeSixesReset=true` | Player sent back to `position_before_three_sixes` | Token flashes red, then snaps back to original position with `ease-out`; reset arrow animation | 350 | `ease-out` | "Reset!" spoken sound | Instant return to fallback square |
| **WIN** | Land exactly on WIN_LOKA (68), direction `win 🕉` | Player wins the game | Token glows gold, expands slightly, then bursts into celebratory particles/confetti; board shakes once | 350 blocking + particles decay ≤1000 ms (non-blocking) | `ease-out` | Triumphant fanfare (short) | Gold glow + "Winner!" text |
| **OVERSHOT_REFUSED** | Roll would exceed TOTAL_PLANS (72), direction `stop 🛑` | Player stays on current square | Token pulses briefly (scale 1→1.2→1) with `ease-in-out`, then nothing | 200 | `ease-in-out` | Soft "bump" sound | No animation (stay put) |
| **STAY put** | Roll result same as current loka (no movement), direction `stop 🛑` | Player stays on same square | Token gently bobs (translateY small) with `ease-in-out`; no displacement | 180 | `ease-in-out` | Light tick sound | No animation |
| **TURN_SWITCH** | After move completes, next player's turn begins | UI rotates to next player | Subtle cross-fade of current player token out, next token in with `ease-out`; turn indicator rotates | 350 | `ease-out` | Soft click | Instant swap |
| **SCREEN_TRANSITION** | Round/level boundary (e.g., new round starts) | Screen/fade between rounds | Darken to black with `ease-out`, then fade in new round state | 400 | `ease-out` | Ambient transition tone | Instant reload |

---

## PRIORITY IMPLEMENTATION ORDER

After owner approval of this registry, implement in this order:

1. **Piece movement** (`STEP_FORWARD`) — most frequent, foundational
2. **Capture/removal** (`SNAKE_SLIDE`) — high impact, legibility
3. **Available-move highlight** — highlight legal moves when player taps token
4. **Win/loss/draw** (`WIN`, `OVERSHOT_REFUSED`, `STAY put`)
5. **Invalid move** — already covered by `OVERSHOT_REFUSED`/`STAY put`
6. **Screen transitions** (`SCREEN_TRANSITION`) — round boundaries

---

## PERFORMANCE NOTES

- **Preferred animation properties:** `transform` (translate, scale, rotate) and `opacity` — never `left`/`top`/`width`/`height` which trigger layout thrash.
- **Reduced-motion fallback:** When `prefers-reduced-motion` is set, all animations above become instant teleport/position update with a single class change. The `Fallback` column documents the exact fallback.
- **FPS target:** 60 FPS; every animation *step* stays within the owner's 120–350 ms band.
- **Timing baseline (measured in code):** `HOP_MS = 260` ms per square today (`main.ts:237`); a six-roll walk is ~1.56 s and input is held `busy` while it runs (`main.ts:195–196`). Proposal: 120 ms/hop → six walk 720 ms; snake/arrow two-hop moves ~420–470 ms.
- **Sequences vs steps:** A multi-hop walk is a sequence of 120 ms steps, not one 350 ms animation. Worst case (six) totals 720 ms — still ~2× faster than today's 1.56 s, and each step stays in band. WIN keeps a 350 ms blocking flourish; particle decay (pool ≤50) runs ≤1000 ms in the background and blocks nothing.
- **Long tasks:** Keep JavaScript main-thread work minimal during animations — no layout reads, no heavy computation while animating.
- **Memory:** Particle effects (win) should be pooled and capped at 50 particles max; auto-clean after 1000 ms.

---

## EVIDENCE WILL BE PRODUCED AFTER IMPLEMENTATION

- Video/GIF of gameplay with animations
- Screenshots of key states (waiting, entering, stepping, winning)
- Full covered-move list from this registry
- FPS report on target device (60 FPS target)
- Commit/PR with animation code, separate from the registry PR
- Separate evidence/status report after deployment

---

## IMPLEMENTATION STATUS (2026-12-03, after owner approval 2026-12-02)

All numbers now live in `apps/webgl/src/motion.ts`, tested row by row by
`apps/webgl/tests/motion.test.ts`. `HOP_MS` is gone — per-hop duration comes
from `motion.ts` (`msFor`), which encodes the approved 120 ms step.

| State | Status | Where |
|---|---|---|
| STEP_FORWARD | **implemented** | `walk()` — 120 ms/hop, `easeInOutCubic`, layout-default arc |
| SNAKE_SLIDE | **implemented** | 300 ms, `easeInQuad`, low arc (peak 0.16); two-hop step-then-carry from `hopsFor` |
| ARROW_LAUNCH | **implemented** | 350 ms, `easeOutCubic`, high arc (peak 1.4) |
| WIN | **implemented** | 350 ms settle + particle burst in `burst.ts` (pool ≤50, decay ≤1000 ms, non-blocking; fires before the reseat rebuilds tokens) |
| ENTER_GAME | **implemented** | `pop()` on `isGameStart` — 300 ms scale swell |
| THREE_SIXES_RESET | **implemented** | `flashReset()` — 350 ms scale swell; the piece's own carry walks as a snake-kind hop |
| OVERSHOT_REFUSED | **implemented** | `bump()` — 200 ms horizontal shake |
| STAY put | **implemented** | `nudge()` — 180 ms vertical bob |
| TURN_SWITCH | **implemented** | `sayNext()` cross-fade — 350 ms, Web Animations API, transform/opacity only |
| WAITING_TO_ENTER | covered by existing CSS | blank-die `invite` breathing animation; reduced-motion already disables it |
| SCREEN_TRANSITION | covered by existing CSS | sheet detent `transition` (transform, 337–339 disable under reduced motion); no round-boundary screen exists to darken |
| Sound cues (all rows) | **not implemented** | no audio surface in `apps/webgl`; `voice.ts`/`supertonic` are TTS, not SFX. Deferred, not faked. |

**Reduced-motion gate:** one switch, `mayAnimate()` in `motion.ts` — reduced
or disabled means nothing moves and every registry fallback applies. The
existing gesture helpers already checked `prefers-reduced-motion` inline.

**Measured gates at commit time:** `npx vitest run` → 623/623 (39 files);
`npx tsc --noEmit` → clean; `npx tsc --noEmit -p tsconfig.src.json` → clean;
`node scripts/audit-configs.mjs` → exit 0; `node scripts/audit-unread.mjs` →
exit 1, pre-existing on clean HEAD (verified against a pristine-HEAD worktree).

---

## COMMITS / PR STATUS (to be filled after implementation)

| Item | Status |
|---|---|
| Registry PR (this doc approved) | `pending` |
| Animation implementation PR | `pending` |
| Performance profile PR | `pending` |
| Evidence (video/GIF/FPS report) | `pending` |

---

## BLOCKERS

- Owner must approve the visual language in this registry before any code is written.
- If Three.js / WebGL stack cannot support some animation type (e.g., particle effects on low-end devices) → mark `BLOCKED` with reason in implementation PR.
- No animation code shall be committed or pushed without explicit owner GO.

---

**Next step:** Owner reviews this registry and either approves the visual language, requests changes, or marks states as `BLOCKED` with reasons. After approval, the animation implementation phase begins.