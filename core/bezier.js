/**
 * Cubic Bezier mathematics for easing curves.
 *
 * A curve is { x1, y1, x2, y2 }. Its end points are fixed at (0,0) and (1,1).
 * X is normalized time, Y is normalized progress. X values must be in 0..1,
 * which guarantees exactly one Y for every X.
 */

/** One coordinate of the curve at parameter t, for control values a and b. */
export function component(a, b, t) {
  const u = 1 - t;
  return 3 * u * u * t * a + 3 * u * t * t * b + t * t * t;
}

/** Derivative of component() with respect to t. */
export function componentSlope(a, b, t) {
  const u = 1 - t;
  return 3 * u * u * a + 6 * u * t * (b - a) + 3 * t * t * (1 - b);
}

/** Point on the curve at parameter t (0..1). t is not the same as time. */
export function pointAt(curve, t) {
  return { x: component(curve.x1, curve.x2, t), y: component(curve.y1, curve.y2, t) };
}

/**
 * Finds t where the curve reaches time x.
 * Newton's method, falling back to bisection when a step leaves the bracket
 * or the slope is too flat. The bracket always contains the answer.
 */
export function solveTForX(curve, x, tolerance = 1e-10) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  let low = 0;
  let high = 1;
  let t = x;
  for (let i = 0; i < 100; i++) {
    const error = component(curve.x1, curve.x2, t) - x;
    if (Math.abs(error) <= tolerance) break;
    if (error > 0) high = t;
    else low = t;
    const slope = componentSlope(curve.x1, curve.x2, t);
    const next = t - error / slope;
    t = slope > 1e-6 && next > low && next < high ? next : (low + high) / 2;
  }
  return t;
}

/** Progress (Y) at normalized time x. This is what an animation shows. */
export function progressAtTime(curve, x) {
  return component(curve.y1, curve.y2, solveTForX(curve, x));
}
