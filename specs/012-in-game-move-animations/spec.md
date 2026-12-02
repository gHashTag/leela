# Specification: In-game move animations

## Problem

The WebGL surface teleports the piece: a throw applies instantly, so a snake
carrying the piece down the board reads exactly like a step that refused to
move. The owner approved a registry of short in-game movements
(`docs/animations/MOVE_STATES.md`, 2026-12-02) because the game should feel
cohesive — movement, refusal, arrival and win each have a visible shape —
without any video insert standing in for gameplay.

## User stories

1. A player who throws 3 watches the piece hop three times, each hop
   120 ms, rather than appear on the destination square.
2. A snake slide accelerates into the drop and keeps low along the board;
   an arrow launch bursts upward and settles; the shapes differ because the
   events differ.
3. A refused throw (waiting for the first six, an overshoot, a stay) answers
   with a gesture on the piece — bump, flash, nudge — so the refusal is seen,
   not guessed from a silent board.
4. Entering the game (the first six at 68) marks the arrival with a pop; the
   piece has just become a player's.
5. A won game celebrates where the piece stands: a particle burst under the
   hard cap of 50 dots, faded out inside one second, drawn only while it is
   alive, and never aimed at a token the reseat has already rebuilt.
6. When the throw changes hands, the say line cross-fades (350 ms) so the
   change is seen; reduced motion keeps the instant swap.
7. With `prefers-reduced-motion`, every movement is skipped and every step is
   still reported — the instant fallback each registry row names.
8. Durations stay inside the owner's bound: 120–350 ms per state. Only the
   particle decay (non-blocking) reaches 1000 ms.
9. Only transforms, opacity and the renderer's own frames are touched: no
   layout reads mid-animation, no permanent render loop, no input held longer
   than the move needs (`busy` releases when the walk lands).
10. Sound cues are named in the registry but are out of scope until an audio
    surface exists; no sound is shipped by this specification.
