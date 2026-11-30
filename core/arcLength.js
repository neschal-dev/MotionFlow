/**
 * Length of a motion path segment.
 *
 * Between two spatial keyframes the path is a cubic Bezier in 2D or 3D. After Effects
 * measures a spatial ease as distance travelled along that path.
 */

// Gauss-Legendre quadrature, 8 points: [node, weight] for the positive half of [-1, 1].
const GAUSS = [
  [0.1834346424956498, 0.362683783378362],
  [0.525532409916329, 0.3137066458778873],
  [0.7966664774136267, 0.2223810344533745],
  [0.9602898564975363, 0.1012285362903763],
];
const PIECES = 128;

const add = (a, b) => a.map((value, i) => value + b[i]);

/** The four control points between two keyframes. Tangents are relative to their keyframe. */
export function controlPoints(from, to) {
  return [from.value, add(from.value, from.outTangent), add(to.value, to.inTangent), to.value];
}

export function createPath([p0, p1, p2, p3]) {
  const blend = (t) => {
    const u = 1 - t;
    return p0.map((_, i) => u * u * u * p0[i] + 3 * u * u * t * p1[i] + 3 * u * t * t * p2[i] + t * t * t * p3[i]);
  };

  const speed = (t) => {
    const u = 1 - t;
    return Math.hypot(...p0.map((_, i) =>
      3 * u * u * (p1[i] - p0[i]) + 6 * u * t * (p2[i] - p1[i]) + 3 * t * t * (p3[i] - p2[i])));
  };

  const lengthBetween = (a, b) => {
    const middle = (a + b) / 2;
    const half = (b - a) / 2;
    return half * GAUSS.reduce(
      (sum, [node, weight]) => sum + weight * (speed(middle - half * node) + speed(middle + half * node)), 0);
  };

  const table = [0];
  for (let i = 1; i <= PIECES; i++) table.push(table[i - 1] + lengthBetween((i - 1) / PIECES, i / PIECES));
  const length = table[PIECES];

  /** The point after travelling the given distance from the start. */
  function pointAtDistance(distance) {
    if (distance <= 0) return blend(0);
    if (distance >= length) return blend(1);
    let piece = 0;
    while (table[piece + 1] < distance) piece++;
    const start = piece / PIECES;
    let low = start;
    let high = (piece + 1) / PIECES;
    for (let i = 0; i < 40; i++) {
      const t = (low + high) / 2;
      if (table[piece] + lengthBetween(start, t) < distance) low = t;
      else high = t;
    }
    return blend((low + high) / 2);
  }

  return { length, pointAtDistance };
}
