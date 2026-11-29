/** Curve limits, input parsing and After Effects compatibility notes. */
import { progressExtent } from "./curveMath.js";

export const LIMITS = Object.freeze({
  x: Object.freeze({ min: 0, max: 1 }),
  y: Object.freeze({ min: -10, max: 10 }),
});

export const DEFAULT_CURVE = Object.freeze({ x1: 0.33, y1: 0, x2: 0.67, y2: 1 });

export const KEYS = Object.freeze(["x1", "y1", "x2", "y2"]);

const limitsFor = (key) => LIMITS[key[0]];
const clamp = (value, { min, max }) => Math.min(max, Math.max(min, value));

/** Rounds away floating point noise. */
export function round(value, decimals) {
  const factor = 10 ** decimals;
  const result = Math.round(value * factor) / factor;
  return result === 0 ? 0 : result; // no "-0"
}

/** Text typed by the user -> { ok: true, value } or { ok: false, message }. */
export function parseCoordinate(key, text) {
  const trimmed = String(text).trim();
  if (!/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(trimmed)) {
    return { ok: false, message: `${key.toUpperCase()} must be a number, such as 0.25.` };
  }
  const value = Number(trimmed);
  const { min, max } = limitsFor(key);
  if (value < min || value > max) {
    return { ok: false, message: `${key.toUpperCase()} must be between ${min} and ${max}.` };
  }
  return { ok: true, value: value === 0 ? 0 : value };
}

/** Lists everything wrong with a curve object. An empty list means valid. */
export function curveErrors(curve) {
  return KEYS.flatMap((key) => {
    const value = curve?.[key];
    const { min, max } = limitsFor(key);
    if (!Number.isFinite(value)) return [`${key} is not a finite number.`];
    return value < min || value > max ? [`${key} is outside ${min}..${max}.`] : [];
  });
}

/** Keeps a dragged handle inside the limits, rounded to 3 decimals. */
export function clampHandle({ x, y }) {
  return { x: round(clamp(x, LIMITS.x), 3), y: round(clamp(y, LIMITS.y), 3) };
}

/** Adds a step to one coordinate (keyboard nudging). */
export function nudge(curve, key, delta) {
  return { ...curve, [key]: clamp(round(curve[key] + delta, 6), limitsFor(key)) };
}

/** Reasons After Effects cannot apply this curve, fully or to some properties. */
export function compatibilityNotes(curve) {
  const notes = [];
  if (curve.x1 < 0.001 || curve.x2 > 0.999) {
    notes.push({
      id: "influence",
      message: "After Effects cannot apply this: X1 must be at least 0.001 and X2 at most 0.999.",
    });
  }
  const { min, max } = progressExtent(curve);
  if (curve.y1 < 0 || curve.y2 > 1 || min < -1e-9 || max > 1 + 1e-9) {
    notes.push({
      id: "spatial",
      message: "Overshoot: will not work on Position or other motion-path properties unless dimensions are separated.",
    });
  }
  return notes;
}
