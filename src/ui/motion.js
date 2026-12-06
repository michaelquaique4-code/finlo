/*
 * Motion engine. Apple's parameterisation: damping ratio and response
 * (the period of the undamped spring, in seconds), not mass and stiffness.
 *
 *   damping 1    critically damped, no overshoot
 *   damping < 1  underdamped, a small settle
 *   response     smaller is snappier
 */

/** Spring constants for a given damping ratio and response. */
export function springConstants(damping, response) {
  const w = (2 * Math.PI) / response;
  return { k: w * w, c: 2 * damping * w };
}

/**
 * Advance a spring by dt seconds with substepped semi-implicit Euler
 * (240 steps a second keeps it stable at any frame rate). Pure.
 */
export function stepSpring(x, v, to, dt, { k, c }) {
  const steps = Math.max(1, Math.ceil(dt * 240));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    const a = -k * (x - to) - c * v;
    v += a * h;
    x += v * h;
  }
  return { x, v };
}

/**
 * Run a spring on requestAnimationFrame.
 * Returns a handle with stop() and live value / velocity.
 * With reduced motion it jumps straight to the target.
 */
export function spring({ from = 0, to, velocity = 0, damping = 1, response = 0.4, restDist = 0.25, restVel = 0.3, onUpdate, onRest, reduced = false, raf, caf, clock }) {
  if (reduced) {
    onUpdate?.(to, 0);
    onRest?.();
    return { stop() {}, value: to, velocity: 0 };
  }
  raf ??= requestAnimationFrame;
  caf ??= cancelAnimationFrame;
  clock ??= () => performance.now();
  const K = springConstants(damping, response);
  let x = from, v = velocity, last = clock(), dead = false, id = 0;
  function tick(now) {
    if (dead) return;
    const dt = Math.min(1 / 30, Math.max(0, (now - last) / 1000)); // clamp long frames so a hiccup cannot explode the spring
    last = now;
    ({ x, v } = stepSpring(x, v, to, dt, K));
    onUpdate?.(x, v);
    if (Math.abs(x - to) < restDist && Math.abs(v) < restVel) {
      onUpdate?.(to, 0);
      dead = true;
      onRest?.();
      return;
    }
    id = raf(tick);
  }
  id = raf(tick);
  return {
    stop() { dead = true; caf(id); },
    get value() { return x; },
    get velocity() { return v; }
  };
}

/**
 * Where a flick would come to rest: Apple's exponential momentum projection.
 * v in px per second, d the per-millisecond deceleration rate.
 */
export function project(v, d = 0.998) {
  return ((v / 1000) * d) / (1 - d);
}

/** Progressive resistance past a boundary: the further you pull, the less it gives. */
export function rubber(over, dim, c = 0.55) {
  return (over * dim * c) / (dim + c * Math.abs(over));
}

/** Release velocity in px per second from recent [time, position] samples. */
export function releaseVelocity(samples) {
  if (samples.length < 2) return 0;
  const [t0, y0] = samples[0];
  const [t1, y1] = samples[samples.length - 1];
  const dt = (t1 - t0) / 1000;
  return dt > 0 ? (y1 - y0) / dt : 0;
}

/** Sheet presets from the motion spec. */
export const SPRINGS = {
  sheetOpen: { damping: 0.86, response: 0.34 },
  sheetClose: { damping: 1, response: 0.26, restDist: 1.2, restVel: 14 },
  dragBack: { damping: 0.86, response: 0.34 }
};

/** Should a released sheet dismiss? Past 40% of its height once momentum is projected, or flicked down fast. */
export function shouldDismiss(y, v, height) {
  return y + project(v) > height * 0.4 || v > 850;
}
