import * as THREE from 'three';
import { describe, expect, it } from 'vitest';

import { Burst } from '../src/burst';
import { MOTION } from '../src/motion';

const ORIGIN = { x: 3, y: 0.5, z: 4 };

/** A hand-stepped clock, so a burst can be driven frame by frame. */
const steppedClock = () => {
  let now = 1_000;
  return {
    now: () => now,
    step: (ms: number): void => {
      now += ms;
    },
  };
};

const heights = (burst: Burst): number[] => {
  const attr = burst.points.geometry.getAttribute('position') as THREE.BufferAttribute;
  return Array.from({ length: attr.count }, (_, at) => attr.getY(at));
};

describe('a fresh burst', () => {
  it('is hidden and quiet', () => {
    const burst = new Burst();
    expect(burst.alive).toBe(false);
    expect(burst.points.visible).toBe(false);
    expect(burst.advance()).toBe(false);
  });

  it('advances to nothing without a fire', () => {
    const clock = steppedClock();
    const burst = new Burst(clock.now);
    clock.step(500);
    expect(burst.advance()).toBe(false);
    expect(burst.points.visible).toBe(false);
  });
});

describe('a fired burst', () => {
  it('shows itself with the default count of dots', () => {
    const clock = steppedClock();
    const burst = new Burst(clock.now);
    burst.fire(ORIGIN);
    expect(burst.alive).toBe(true);
    expect(burst.points.visible).toBe(true);
    const attr = burst.points.geometry.getAttribute('position') as THREE.BufferAttribute;
    expect(attr.count).toBe(MOTION.particles.count);
  });

  it('keeps the pool cap when asked for more', () => {
    const clock = steppedClock();
    const burst = new Burst(clock.now);
    burst.fire(ORIGIN, 10_000);
    const attr = burst.points.geometry.getAttribute('position') as THREE.BufferAttribute;
    expect(attr.count).toBe(MOTION.particles.cap);
    expect(MOTION.particles.cap).toBeLessThanOrEqual(50);
  });

  it('is gone by its own decay', () => {
    const clock = steppedClock();
    const burst = new Burst(clock.now);
    burst.fire(ORIGIN);
    let frames = 0;
    while (burst.advance()) {
      clock.step(60);
      frames += 1;
      expect(frames).toBeLessThan(60);
    }
    expect(burst.alive).toBe(false);
    expect(burst.points.visible).toBe(false);
    expect(burst.points.geometry.getAttribute('position')).toBeUndefined();
    // At 60 ms a frame, a second of decay is a little over sixteen frames.
    expect(frames).toBeGreaterThan(10);
  });

  it('fades as it dies', () => {
    const clock = steppedClock();
    const burst = new Burst(clock.now);
    burst.fire(ORIGIN);
    expect(burst.points.material.opacity).toBe(1);
    clock.step(MOTION.particles.decayMs / 2);
    burst.advance();
    expect(burst.points.material.opacity).toBeCloseTo(0.5, 5);
    clock.step(MOTION.particles.decayMs / 2 + 1);
    burst.advance();
    expect(burst.points.material.opacity).toBe(0);
  });

  it('rises and then falls, without teleporting', () => {
    const clock = steppedClock();
    const burst = new Burst(clock.now);
    burst.fire(ORIGIN);
    let top = -Infinity;
    let final: number[] = [];
    for (let frame = 0; frame < 24; frame += 1) {
      if (!burst.advance()) break;
      clock.step(60);
      for (const y of heights(burst)) top = Math.max(top, y);
      final = heights(burst);
    }
    // The dots celebrate before they fall: something got above the piece.
    expect(top).toBeGreaterThan(ORIGIN.y);
    // And gravity wins in the end — every dot ends below the burst's peak.
    for (const y of final) expect(y).toBeLessThan(top);
  });

  it('clamps a huge gap so dots fall instead of teleport', () => {
    const clock = steppedClock();
    const burst = new Burst(clock.now);
    burst.fire(ORIGIN);
    // Nine tenths of a second in one step — a tab coming back from the
    // background — is still inside the decay, so the burst stays alive. But
    // the physics step is clamped, so no dot can fall below where it started
    // in that single frame.
    clock.step(900);
    expect(burst.advance()).toBe(true);
    for (const y of heights(burst)) expect(y).toBeGreaterThanOrEqual(ORIGIN.y);
  });

  it('replaces a running burst rather than doubling it', () => {
    const clock = steppedClock();
    const burst = new Burst(clock.now);
    burst.fire(ORIGIN);
    clock.step(100);
    burst.advance();
    burst.fire(ORIGIN, 10);
    const attr = burst.points.geometry.getAttribute('position') as THREE.BufferAttribute;
    expect(attr.count).toBe(10);
    expect(burst.alive).toBe(true);
  });
});

describe('a disposed burst', () => {
  it('gives the geometry and material back', () => {
    const clock = steppedClock();
    const burst = new Burst(clock.now);
    burst.fire(ORIGIN);
    let geometryFreed = false;
    let materialFreed = false;
    burst.points.geometry.addEventListener('dispose', () => {
      geometryFreed = true;
    });
    burst.points.material.addEventListener('dispose', () => {
      materialFreed = true;
    });
    burst.dispose();
    expect(geometryFreed).toBe(true);
    expect(materialFreed).toBe(true);
    expect(burst.alive).toBe(false);
    expect(burst.points.visible).toBe(false);
  });

  it('disposes cleanly without ever being fired', () => {
    const burst = new Burst();
    expect(() => burst.dispose()).not.toThrow();
  });
});
