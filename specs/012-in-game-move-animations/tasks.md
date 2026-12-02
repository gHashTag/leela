# Tasks

- [x] Write the registry `docs/animations/MOVE_STATES.md` and have it approved
      by the owner (2026-12-02; 120 ms per hop confirmed).
- [x] Add `motion.ts` — durations, easings, arc peaks, particle math, the
      `mayAnimate` gate — and test it against the registry row by row.
- [x] Wire `main.ts` to the module: per-hop duration/easing/peak in `walk()`,
      gesture helpers (bump, flash, nudge, pop), stay-gesture dispatch read
      off the engine event, `isGameStart` arrival pop, win-branch celebration.
- [x] Extract the win burst into `burst.ts` and rewire `scene.ts` to it
      (frame loop keeps drawing while it is alive; dispose with the board).
- [x] Add the TURN_SWITCH cross-fade in `sayNext`, transform/opacity only.
- [x] Record that WAITING_TO_ENTER and SCREEN_TRANSITION are covered by the
      existing die-invite and sheet-detent animations rather than new code.
- [ ] Record reels for ENTER_GAME, STEP_FORWARD, ARROW_LAUNCH, SNAKE_SLIDE,
      WIN and THREE_SIXES_RESET, with the FPS report and evidence, after the
      owner's go for the recording pass.
- [ ] Ship the sound cues when an audio surface exists (out of scope here).

## Boundaries honoured

- No engine or rules change: `packages/engine` is untouched; every trigger is
  read off `MoveEvent`, and a behaviour change would need a new `RuleSet`.
- No video insert stands in for gameplay; the reels are recordings *of* the
  in-game animations, not replacements for them.
- No push, deploy or publish: this work lands on `unified` locally and waits
  for the owner's explicit go.
