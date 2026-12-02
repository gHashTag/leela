/**
 * Motion — the one place where the game's animation numbers live.
 *
 * `docs/animations/MOVE_STATES.md` is the registry this encodes: every
 * duration, easing and particle bound below has a row there, and neither
 * file is allowed to drift from the other. No rendering lives here — this
 * module is numbers and pure math so the tests can hold it without a
 * WebGL context, and `main.ts` does the drawing.
 *
 * Three house rules, from the owner's brief:
 *  - animate transforms and opacity only, never layout;
 *  - everything is short (120–350 ms) and never holds input longer than
 *    the move itself needs;
 *  - a hidden tab must not hang a turn — every animated wait in `main.ts`
 *    keeps a `setTimeout` backstop alongside its animation frames.
 */

/** Milliseconds per state. Each maps to a row in MOVE_STATES.md. */
export const MOTION = {
  /** STEP_FORWARD — per square, not per move. */
  step: 120,
  /** SNAKE_SLIDE — the carry from head to foot. */
  snake: 300,
  /** ARROW_LAUNCH — the carry from foot to tip. */
  arrow: 350,
  /** WIN — the blocking settle. The particle decay after it is non-blocking. */
  win: 350,
  /** OVERSHOT_REFUSED — the pulse on a square the roll refused. */
  overshot: 200,
  /** STAY put — the bob on a throw that changed nothing else. */
  stay: 180,
  /** ENTER_GAME — the arrival pop when a seat enters at START_LOKA. */
  enter: 300,
  /** THREE_SIXES_RESET — the red flash; the piece itself has already moved. */
  reset: 350,
  /** TURN_SWITCH — the cross-fade when the throw changes hands. */
  turn: 350,
  /** Particles: a pool, not a spawn. Capped hard, gone inside decayMs. */
  particles: { cap: 50, count: 24, decayMs: 1000 },
} as const;

/**
 * The switch every movement reads before it plays. `reduced` is the
 * player's ask through the browser (prefers-reduced-motion); `enabled`
 * is the game's own tap. Either false and nothing moves: everything
 * lands instantly, which is the fallback every registry row names.
 */
export const mayAnimate = (reduced: boolean, enabled = true): boolean =>
  enabled && !reduced;

/**
 * Easing curves, local so nothing here depends on a CSS engine.
 * Each is clamped to [0, 1] before evaluating, so the promise in the
 * tests — f(0) === 0, f(1) === 1, never outside [0, 1] for any input —
 * holds even if a caller forgets to clamp its own time.
 */
const clamp01 = (t: number): number => Math.min(1, Math.max(0, t));

export const easeInOutCubic = (raw: number): number => {
  const t = clamp01(raw);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};

export const easeOutCubic = (raw: number): number =>
  1 - Math.pow(1 - clamp01(raw), 3);

export const easeInQuad = (raw: number): number => {
  const t = clamp01(raw);
  return t * t;
};

export type HopKind = 'step' | 'snake' | 'arrow' | 'win' | 'stay';

/**
 * Everything `msFor` can answer: the hop kinds plus the gesture states that
 * have a duration but no hop of their own — a refusal, a reset flash, an
 * arrival pop, a change of hands.
 */
export type MotionKind = HopKind | 'overshot' | 'reset' | 'enter' | 'turn';

/**
 * The curve a hop rides. A step breathes both ways; a snake accelerates
 * into the drop; an arrow bursts out and settles; a win rises gently.
 */
export const easingFor = (kind: HopKind): ((t: number) => number) => {
  switch (kind) {
    case 'snake':
      return easeInQuad;
    case 'arrow':
    case 'win':
      return easeOutCubic;
    default:
      return easeInOutCubic;
  }
};

/**
 * Arc height for the hop, in board units, handed to `hopPoint`'s `peak`.
 * `undefined` keeps the layout default (0.9): a step hops like a step.
 * A snake barely lifts — it slides along the board; an arrow lofts high;
 * a win settles down onto the last square rather than bouncing on it.
 */
export const peakFor = (kind: HopKind): number | undefined => {
  switch (kind) {
    case 'snake':
      return 0.16;
    case 'arrow':
      return 1.4;
    case 'win':
      return 0.55;
    default:
      return undefined;
  }
};

/** How long a hop or gesture of this kind takes, per MOVE_STATES.md. */
export const msFor = (kind: MotionKind): number => {
  switch (kind) {
    case 'snake':
      return MOTION.snake;
    case 'arrow':
      return MOTION.arrow;
    case 'win':
      return MOTION.win;
    case 'stay':
      return MOTION.stay;
    case 'overshot':
      return MOTION.overshot;
    case 'reset':
      return MOTION.reset;
    case 'enter':
      return MOTION.enter;
    case 'turn':
      return MOTION.turn;
    default:
      return MOTION.step;
  }
};

/** A token's settled scale. `makeToken` builds at this; pulses depart and return. */
export const TOKEN_SCALE = 1.15;

/**
 * One burst dot. Positions are board units around the burst origin;
 * velocities are board units per second, biased upward so the burst
 * reads as celebration rather than an explosion.
 */
export interface Dot {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
}

export interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/**
 * A burst of dots from one point. `roll` is the randomness seam — the
 * tests pass a seeded die so a burst is reproducible; the game passes
 * `Math.random`. The count is clamped to the pool cap: asking for more
 * dots than the cap is silently answered with the cap, never a queue.
 */
export const makeBurst = (
  origin: Vec3,
  count: number = MOTION.particles.count,
  roll: () => number = Math.random,
): Dot[] => {
  const made: Dot[] = [];
  const total = Math.max(0, Math.min(MOTION.particles.cap, Math.floor(count)));
  for (let at = 0; at < total; at += 1) {
    // A point on the unit sphere, then biased up: vy leans positive so
    // the puff rises before gravity takes it.
    const azimuth = roll() * Math.PI * 2;
    const elevation = Math.asin(roll() * 2 - 1);
    const speed = 0.9 + roll() * 0.9;
    made.push({
      x: origin.x,
      y: origin.y,
      z: origin.z,
      vx: Math.cos(azimuth) * Math.cos(elevation) * speed,
      vy: Math.abs(Math.sin(elevation)) * speed + 0.35 * speed,
      vz: Math.sin(azimuth) * Math.cos(elevation) * speed,
    });
  }
  return made;
};

/**
 * Moves the dots on by `seconds` and returns their new positions.
 * Gravity pulls only on vy, and it pulls before the step is taken:
 * semi-implicit Euler — velocity first, then position with the new
 * velocity — so a long step still lands lower, not just slower.
 * Pure: reads one array, returns another, so a caller mid-frame can
 * never observe a half-advanced burst.
 */
export const advanceDots = (
  dots: readonly Dot[],
  seconds: number,
  gravity: number = -3.4,
): Dot[] =>
  dots.map((dot) => {
    const vy = dot.vy + gravity * seconds;
    return {
      x: dot.x + dot.vx * seconds,
      y: dot.y + vy * seconds,
      z: dot.z + dot.vz * seconds,
      vx: dot.vx,
      vy,
      vz: dot.vz,
    };
  });

/** A burst is over when its age reaches the decay bound. */
export const burstDone = (ageMs: number): boolean =>
  ageMs >= MOTION.particles.decayMs;
