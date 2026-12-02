import * as THREE from 'three';

import { advanceDots, burstDone, makeBurst, MOTION, type Dot, type Vec3 } from './motion';

/**
 * The win burst: a handful of points that leave the winning piece, fall back,
 * and are gone inside a second.
 *
 * It is a class rather than a function because it owns a little state that has
 * to survive between frames — the dots, when the burst started, when it was
 * last stepped. The board asks it two things: `fire` when a player wins, and
 * `advance` once per frame while it is alive.
 *
 * The clock is injected so the tests can step time by hand; the game passes
 * `performance.now`.
 */
export class Burst {
  private readonly geometry = new THREE.BufferGeometry();
  private readonly material = new THREE.PointsMaterial({
    color: new THREE.Color('#f6d89a'),
    size: 0.09,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });

  /** The object to put in the scene. Hidden until something fires. */
  readonly points = new THREE.Points(this.geometry, this.material);

  private dots: Dot[] = [];
  private started = 0;
  private last: number | null = null;

  constructor(private readonly now: () => number = () => performance.now()) {
    this.points.visible = false;
  }

  /** Whether anything is still alive to draw. */
  get alive(): boolean {
    return this.dots.length > 0;
  }

  /**
   * Throws a burst from `origin`.
   *
   * A burst fired while another is running replaces it: a second win starts a
   * new celebration rather than doubling the dots on screen.
   */
  fire(origin: Vec3, count: number = MOTION.particles.count): void {
    this.dots = makeBurst(origin, count);
    this.started = this.now();
    this.last = this.started;

    const positions = new Float32Array(this.dots.length * 3);
    for (const [at, dot] of this.dots.entries()) {
      positions.set([dot.x, dot.y, dot.z], at * 3);
    }
    this.geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.material.opacity = 1;
    this.points.visible = this.dots.length > 0;
  }

  /**
   * One step of the burst. True while there is still something to draw.
   *
   * The step is clamped so a backgrounded tab cannot come back and fire every
   * particle to the floor in a single frame — the dots would teleport instead
   * of fall, and the burst would read as a snap rather than a celebration.
   */
  advance(): boolean {
    if (this.dots.length === 0) return false;

    const now = this.now();
    const elapsed = now - this.started;
    if (burstDone(elapsed)) {
      this.clear();
      return false;
    }

    const seconds = this.last === null ? 0 : Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.dots = advanceDots(this.dots, seconds);

    const positions = this.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (!positions) return false;
    for (const [at, dot] of this.dots.entries()) {
      positions.setXYZ(at, dot.x, dot.y, dot.z);
    }
    positions.needsUpdate = true;
    this.material.opacity = Math.max(0, 1 - elapsed / MOTION.particles.decayMs);
    return true;
  }

  /** Stops the burst and hides it. Safe to call when nothing is running. */
  clear(): void {
    this.dots = [];
    this.last = null;
    this.material.opacity = 0;
    this.points.visible = false;
    this.geometry.deleteAttribute('position');
  }

  /** Gives the GPU resources back. */
  dispose(): void {
    this.clear();
    this.geometry.dispose();
    this.material.dispose();
  }
}
