import { describe, it, expect } from 'vitest';
import { springConstants, stepSpring, spring, project, rubber, releaseVelocity, shouldDismiss, SPRINGS } from '../../src/ui/motion.js';

/** Simulate a spring at 60fps and return the trajectory. */
function simulate({ from, to, velocity = 0, damping, response }, seconds = 2) {
  const K = springConstants(damping, response);
  let x = from, v = velocity;
  const xs = [];
  for (let i = 0; i < seconds * 60; i++) {
    ({ x, v } = stepSpring(x, v, to, 1 / 60, K));
    xs.push(x);
  }
  return { xs, x, v };
}

describe('spring physics', () => {
  it('settles on the target', () => {
    const { x, v } = simulate({ from: 600, to: 0, ...SPRINGS.sheetOpen });
    expect(Math.abs(x)).toBeLessThan(0.01);
    expect(Math.abs(v)).toBeLessThan(0.1);
  });

  it('does not overshoot when critically damped', () => {
    const { xs } = simulate({ from: 0, to: 600, ...SPRINGS.sheetClose });
    expect(Math.max(...xs)).toBeLessThanOrEqual(600.0001);
  });

  it('overshoots a little when underdamped (the sheet "settle")', () => {
    const { xs } = simulate({ from: 600, to: 0, ...SPRINGS.sheetOpen });
    const min = Math.min(...xs);
    expect(min).toBeLessThan(0);
    expect(min).toBeGreaterThan(-15); // a settle, not a bounce
  });

  it('is frame-rate independent thanks to substepping', () => {
    const K = springConstants(0.86, 0.34);
    let a = { x: 600, v: 0 }, b = { x: 600, v: 0 };
    for (let i = 0; i < 30; i++) a = stepSpring(a.x, a.v, 0, 1 / 30, K);
    for (let i = 0; i < 120; i++) b = stepSpring(b.x, b.v, 0, 1 / 120, K);
    expect(a.x).toBeCloseTo(b.x, 1);
  });

  it('carries release velocity into the animation with no seam', () => {
    const withVel = simulate({ from: 100, to: 600, velocity: 3000, ...SPRINGS.sheetClose }, 0.05);
    const without = simulate({ from: 100, to: 600, velocity: 0, ...SPRINGS.sheetClose }, 0.05);
    expect(withVel.x).toBeGreaterThan(without.x);
  });

  it('runs on an injected frame loop and reports rest', () => {
    let t = 0;
    const queue = [];
    const values = [];
    let rested = false;
    spring({
      from: 300, to: 0, ...SPRINGS.sheetOpen,
      raf: fn => queue.push(fn), caf: () => {}, clock: () => t,
      onUpdate: x => values.push(x), onRest: () => (rested = true)
    });
    for (let i = 0; i < 300 && queue.length; i++) {
      t += 16.67;
      queue.shift()(t);
    }
    expect(rested).toBe(true);
    expect(values.at(-1)).toBe(0);
  });

  it('jumps to the end under reduced motion', () => {
    const values = [];
    let rested = false;
    spring({ from: 300, to: 0, reduced: true, onUpdate: x => values.push(x), onRest: () => (rested = true) });
    expect(values).toEqual([0]);
    expect(rested).toBe(true);
  });
});

describe('gesture maths', () => {
  it('projects momentum exponentially', () => {
    expect(project(0)).toBe(0);
    expect(project(1000)).toBeCloseTo(499, 0);
    expect(project(-1000)).toBeCloseTo(-499, 0);
  });

  it('resists more the further you pull', () => {
    const dim = 600;
    expect(rubber(0, dim)).toBe(0);
    expect(rubber(100, dim)).toBeLessThan(100);
    expect(rubber(200, dim) - rubber(100, dim)).toBeLessThan(rubber(100, dim));
    expect(rubber(1e6, dim)).toBeLessThan(dim); // bounded
  });

  it('measures release velocity from samples', () => {
    expect(releaseVelocity([[0, 100], [100, 200]])).toBe(1000);
    expect(releaseVelocity([[0, 100]])).toBe(0);
  });

  it('dismisses on distance or on a fast flick', () => {
    expect(shouldDismiss(300, 0, 600)).toBe(true);
    expect(shouldDismiss(100, 0, 600)).toBe(false);
    expect(shouldDismiss(50, 900, 600)).toBe(true);
    expect(shouldDismiss(100, 400, 600)).toBe(true); // 100 + ~200 of momentum crosses 240
    expect(shouldDismiss(50, -500, 600)).toBe(false);
  });
});
