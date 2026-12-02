# Plan

## Architecture

1. One module owns the numbers. `apps/webgl/src/motion.ts` encodes the
   registry — durations, easing curves, arc peaks, particle bounds, the
   reduced-motion gate — as pure numbers and math with no rendering, so the
   tests can hold it without a WebGL context. `MOVE_STATES.md` and this
   module may not drift: the tests assert the registry row by row.
2. `main.ts` keeps its shape — the board draws, `Play` decides, this walks
   between them. Per-hop duration, easing and peak come from `motion.ts`;
   every animated wait keeps a `setTimeout` backstop; `busy` still releases
   the moment the walk lands.
3. One roll may be several hops (`hopsFor` already splits a snake or arrow
   into step-then-carry), so the walk loop simply walks each hop with its own
   kind. Gestures (bump, flash, nudge, pop) fire when every hop is a stay,
   read off the engine event, not guessed.
4. The win burst is a small class, `burst.ts`, on top of the particle math in
   `motion.ts`: injected clock so tests are deterministic, positions written
   through a `THREE.BufferAttribute`, opacity faded over `decayMs`, disposed
   with the board. `scene.ts` only wires it into the frame loop — the frame
   loop keeps drawing while the celebration is alive, and never otherwise.
5. The turn-switch cross-fade rides the Web Animations API on the say line:
   transform and opacity only, gated by the same reduced-motion switch.
6. Waiting and screen transitions stay where they already are: the blank die's
   invite animation and the sheet's detent transition, both of which already
   disable themselves under reduced motion. The registry records them as
   covered rather than duplicating them.
