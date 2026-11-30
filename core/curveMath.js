/** Curve bounds and graph coordinate conversion. */
import { component } from "./bezier.js";

/** Exact lowest and highest progress reached by the curve. */
export function progressExtent({ y1, y2 }) {
  // dy/dt = 3 (a t^2 + b t + c)
  const a = 3 * y1 - 3 * y2 + 1;
  const b = 2 * (y2 - 2 * y1);
  const c = y1;
  const roots = [];
  if (Math.abs(a) < 1e-12) {
    if (Math.abs(b) > 1e-12) roots.push(-c / b);
  } else {
    const d = b * b - 4 * a * c;
    if (d >= 0) roots.push((-b + Math.sqrt(d)) / (2 * a), (-b - Math.sqrt(d)) / (2 * a));
  }
  const values = [0, 1, ...roots.filter((t) => t > 0 && t < 1).map((t) => component(y1, y2, t))];
  return { min: Math.min(...values), max: Math.max(...values) };
}

/** True when progress never goes backwards. Required for motion paths. */
export function isMonotonic({ y1, y2 }) {
  // dy/dt = 3 (a t^2 + b t + c). Its lowest value is at an end or at the vertex.
  const a = 3 * y1 - 3 * y2 + 1;
  const b = 2 * (y2 - 2 * y1);
  const c = y1;
  const lows = [c, a + b + c];
  const vertex = a > 0 ? -b / (2 * a) : -1;
  if (vertex > 0 && vertex < 1) lows.push(c - (b * b) / (4 * a));
  return Math.min(...lows) >= -1e-9;
}

/** Vertical range of the graph: keeps the curve and both handles visible. */
export function graphRange(curve) {
  const extent = progressExtent(curve);
  const low = Math.min(extent.min, curve.y1, curve.y2);
  const high = Math.max(extent.max, curve.y1, curve.y2);
  return { min: Math.min(-0.25, low - 0.15), max: Math.max(1.25, high + 0.15) };
}

/**
 * Converts between curve coordinates and screen pixels.
 * Screen Y grows downward, curve Y grows upward.
 */
export function createViewport({ width, height, padding, range }) {
  const innerWidth = Math.max(1, width - 2 * padding);
  const innerHeight = Math.max(1, height - 2 * padding);
  const span = range.max - range.min;
  return {
    toScreen: ({ x, y }) => ({
      x: padding + x * innerWidth,
      y: padding + ((range.max - y) / span) * innerHeight,
    }),
    toCurve: ({ x, y }) => ({
      x: (x - padding) / innerWidth,
      y: range.max - ((y - padding) / innerHeight) * span,
    }),
  };
}

/** SVG path of the curve. Scaling a Bezier's control points is exact, so no sampling. */
export function svgPath(curve, viewport) {
  const [start, c1, c2, end] = [
    { x: 0, y: 0 },
    { x: curve.x1, y: curve.y1 },
    { x: curve.x2, y: curve.y2 },
    { x: 1, y: 1 },
  ].map(viewport.toScreen);
  return `M ${start.x} ${start.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${end.x} ${end.y}`;
}
