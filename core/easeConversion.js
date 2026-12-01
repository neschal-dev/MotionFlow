/**
 * Converts between a normalized curve and After Effects temporal ease.
 *
 * For a segment lasting dt seconds whose value changes by dv:
 *   outInfluence = 100 * x1          outSpeed = (dv / dt) * y1 / x1
 *   inInfluence  = 100 * (1 - x2)    inSpeed  = (dv / dt) * (1 - y2) / (1 - x2)
 * Confirmed in After Effects 27.0 with tests/ae/probe-temporal-ease.jsx.
 */
import { controlPoints, createPath } from "./arcLength.js";
import { progressAtTime } from "./bezier.js";

/** Allowed influence in After Effects, in percent. */
export const INFLUENCE = Object.freeze({ min: 0.1, max: 100 });

/** Accepted difference between the curve and After Effects, as a share of the change. */
export const TOLERANCE = 0.001;

export const SAMPLE_FRACTIONS = Object.freeze([0.1, 0.25, 0.5, 0.75, 0.9]);

const asList = (value) => (Array.isArray(value) ? value : [value]);
const clampInfluence = (value) => Math.min(INFLUENCE.max, Math.max(INFLUENCE.min, value));
const noNegativeZero = (value) => (value === 0 ? 0 : value);

/** Value change for each ease entry. A motion path has one: its length. */
export function valueChanges(from, to, spatial) {
  if (spatial) return [createPath(controlPoints(from, to)).length];
  const start = asList(from.value);
  return asList(to.value).map((end, i) => end - start[i]);
}

/** Ease for the two sides of a segment. The curve must be inside After Effects' limits. */
export function curveToEase({ x1, y1, x2, y2 }, duration, change) {
  const average = change / duration;
  return {
    out: { speed: noNegativeZero((average * y1) / x1), influence: clampInfluence(100 * x1) },
    in: { speed: noNegativeZero((average * (1 - y2)) / (1 - x2)), influence: clampInfluence(100 * (1 - x2)) },
  };
}

/** The reverse of curveToEase. `change` must not be zero. */
export function easeToCurve(outEase, inEase, duration, change) {
  const x1 = outEase.influence / 100;
  const x2 = 1 - inEase.influence / 100;
  return {
    x1,
    y1: (outEase.speed * x1 * duration) / change,
    x2,
    y2: 1 - (inEase.speed * (1 - x2) * duration) / change,
  };
}

/** A Linear side's influence in percent: its handle reaches one sixth of the way. */
export const LINEAR_INFLUENCE = 100 / 6;

/** Bezier ease that draws what a Linear side draws: a handle on the straight line. */
export function linearEase(from, to, spatial) {
  const duration = to.time - from.time;
  return valueChanges(from, to, spatial).map((change) => ({
    speed: noNegativeZero(change / duration),
    influence: LINEAR_INFLUENCE,
  }));
}

/**
 * Where After Effects should be at points inside a segment.
 * `tolerance` is one distance for a motion path, otherwise one number per dimension.
 */
export function sampleSegment(from, to, curve, spatial, fractions = SAMPLE_FRACTIONS) {
  const path = spatial ? createPath(controlPoints(from, to)) : null;
  const start = asList(from.value);
  const changes = spatial ? null : valueChanges(from, to, false);
  return fractions.map((fraction) => {
    const time = from.time + (to.time - from.time) * fraction;
    const progress = progressAtTime(curve, fraction);
    if (spatial) {
      return {
        time,
        value: path.pointAtDistance(progress * path.length),
        tolerance: path.length * TOLERANCE + 0.001,
      };
    }
    const values = changes.map((change, i) => start[i] + change * progress);
    const tolerances = changes.map((change) => Math.abs(change) * TOLERANCE + 0.0001);
    return Array.isArray(from.value)
      ? { time, value: values, tolerance: tolerances }
      : { time, value: values[0], tolerance: tolerances[0] };
  });
}
