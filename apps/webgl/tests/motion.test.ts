import { describe, expect, it } from 'vitest';

import {
  MOTION,
  TOKEN_SCALE,
  advanceDots,
  burstDone,
  easingFor,
  easeInQuad,
  easeInOutCubic,
  easeOutCubic,
  makeBurst,
  mayAnimate,
  msFor,
  peakFor,
} from '../src/motion';

/**
 * Motion holds the game's animation numbers, so the tests hold the
 * registry: every duration here is the number MOVE_STATES.md promises,
 * and every easing is a curve that starts at rest, ends at rest and
 * never runs outside [0, 1] — a curve that overshoots is a curve that
 * teleports a piece past its square for a frame.
 */

/** A seeded stand-in for Math.random, so bursts are reproducible. */
const seeded = (seed: number): (() => number) => {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
};

const ORIGIN = { x: 1, y: 0.2, z: -3 };

describe('motion durations', () => {
  it('matches the MOVE_STATES.md registry', () => {
    expect(MOTION.step).toBe(120);
    expect(MOTION.snake).toBe(300);
    expect(MOTION.arrow).toBe(350);
    expect(MOTION.win).toBe(350);
    expect(MOTION.overshot).toBe(200);
    expect(MOTION.stay).toBe(180);
    expect(MOTION.enter).toBe(300);
    expect(MOTION.reset).toBe(350);
    expect(MOTION.turn).toBe(350);
  });

  it('maps each hop kind to its state duration', () => {
    expect(msFor('step')).toBe(120);
    expect(msFor('snake')).toBe(300);
    expect(msFor('arrow')).toBe(350);
    expect(msFor('win')).toBe(350);
    expect(msFor('stay')).toBe(180);
    expect(msFor('overshot')).toBe(200);
    expect(msFor('reset')).toBe(350);
    expect(msFor('enter')).toBe(300);
    expect(msFor('turn')).toBe(350);
  });

  it("keeps every duration inside the owner's short-motion bound", () => {
    // 120–350 ms per step, per the brief; the pool decay is the one
    // deliberate exception and it is non-blocking.
    for (const ms of [MOTION.step, MOTION.snake, MOTION.arrow, MOTION.win, MOTION.overshot, MOTION.stay, MOTION.enter, MOTION.reset, MOTION.turn]) {
      expect(ms).toBeGreaterThanOrEqual(120);
      expect(ms).toBeLessThanOrEqual(350);
    }
    expect(MOTION.particles.decayMs).toBeLessThanOrEqual(1000);
  });

  it('lets one switch silence every movement', () => {
    // The reduced-motion ask and the game's own tap both land on the same
    // gate: either false and nothing plays, which is the fallback every
    // registry row names.
    expect(mayAnimate(false)).toBe(true);
    expect(mayAnimate(true)).toBe(false);
    expect(mayAnimate(false, false)).toBe(false);
    expect(mayAnimate(true, false)).toBe(false);
  });
});

describe('motion easings', () => {
  const curves = [easeInOutCubic, easeOutCubic, easeInQuad];

  it('starts at rest and ends at rest', () => {
    for (const curve of curves) {
      expect(curve(0)).toBe(0);
      expect(curve(1)).toBe(1);
    }
  });

  it('never leaves [0, 1]', () => {
    for (const curve of curves) {
      for (let at = -20; at <= 120; at += 1) {
        const t = at / 100;
        const value = curve(t);
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThanOrEqual(1);
      }
    }
  });

  it('rides the curve each hop kind promises', () => {
    expect(easingFor('step')).toBe(easeInOutCubic);
    expect(easingFor('snake')).toBe(easeInQuad);
    expect(easingFor('arrow')).toBe(easeOutCubic);
    expect(easingFor('win')).toBe(easeOutCubic);
    expect(easingFor('stay')).toBe(easeInOutCubic);
  });
});

describe('motion arc peaks', () => {
  it('keeps a step on the layout default', () => {
    expect(peakFor('step')).toBeUndefined();
    expect(peakFor('stay')).toBeUndefined();
  });

  it('slides a snake low and lofts an arrow high', () => {
    expect(peakFor('snake')).toBeLessThan(0.3);
    expect(peakFor('arrow')).toBeGreaterThan(1.2);
    expect(peakFor('win')).toBeLessThan(1);
  });
});

describe('particle bursts', () => {
  it('caps the pool no matter what was asked for', () => {
    expect(makeBurst(ORIGIN, 10_000).length).toBe(MOTION.particles.cap);
    expect(MOTION.particles.cap).toBe(50);
  });

  it('clamps a nonsense count to nothing', () => {
    expect(makeBurst(ORIGIN, -4).length).toBe(0);
    expect(makeBurst(ORIGIN, 2.9).length).toBe(2);
  });

  it('spawns every dot at the origin, reproducibly', () => {
    const first = makeBurst(ORIGIN, 24, seeded(7));
    const second = makeBurst(ORIGIN, 24, seeded(7));
    expect(first).toEqual(second);
    for (const dot of first) {
      expect(dot.x).toBe(ORIGIN.x);
      expect(dot.y).toBe(ORIGIN.y);
      expect(dot.z).toBe(ORIGIN.z);
    }
  });

  it("pulls every dot's climb back down", () => {
    const dots = makeBurst(ORIGIN, 24, seeded(3));
    const risen = advanceDots(dots, 0.1);
    for (let at = 0; at < risen.length; at += 1) {
      const away =
        Math.abs(risen[at].x - ORIGIN.x) +
        Math.abs(risen[at].y - ORIGIN.y) +
        Math.abs(risen[at].z - ORIGIN.z);
      expect(away).toBeGreaterThan(0);
      // Gravity is the only force on vy: one step down by g·dt, every dot.
      expect(risen[at].vy).toBeCloseTo(dots[at].vy - 3.4 * 0.1, 10);
    }
    // Given long enough, every dot is past its apex: 1.5 s of fall takes
    // even the fastest launch below its 100 ms height.
    const fallen = advanceDots(risen, 1.4);
    for (let at = 0; at < fallen.length; at += 1) {
      expect(fallen[at].y).toBeLessThan(risen[at].y);
    }
  });

  it('is pure: advancing reads one array and returns another', () => {
    const dots = makeBurst(ORIGIN, 4, seeded(11));
    const snapshot = dots.map((dot) => ({ ...dot }));
    advanceDots(dots, 0.25);
    expect(dots).toEqual(snapshot);
  });

  it('finishes inside the decay bound and no sooner', () => {
    expect(burstDone(MOTION.particles.decayMs - 1)).toBe(false);
    expect(burstDone(MOTION.particles.decayMs)).toBe(true);
  });
});

describe('token scale', () => {
  it('is the scale makeToken builds at, so pulses return home', () => {
    expect(TOKEN_SCALE).toBe(1.15);
  });
});
