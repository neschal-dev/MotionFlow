/** Turns the easing of an existing segment back into a curve, when that is possible. */
import {
  LINEAR_INFLUENCE, SAMPLE_FRACTIONS, TOLERANCE, easeToCurve, sampleSegment, valueChanges,
} from "./easeConversion.js";
import { easeLabels, isSpatial } from "./keyframes.js";
import { KEYS, curveErrors, round } from "./validation.js";

const NO_CHANGE = 1e-9;
const alike = (a, b) => KEYS.every((key) => Math.abs(a[key] - b[key]) < 0.001);

/**
 * Returns { options, notes, reason }.
 * Each option is { label, curve, dimensions }. Several options mean the dimensions differ.
 */
export function inspectSegment(property, { from, to, reason }) {
  const none = (why) => ({ options: [], notes: [], reason: why });
  if (reason) return none("A roving keyframe has no fixed curve.");
  if (from.outType === "hold") return none("Hold: the value jumps, so there is no curve.");

  const spatial = isSpatial(property.valueType);
  const duration = to.time - from.time;
  const changes = valueChanges(from, to, spatial);
  const labels = easeLabels(property.valueType, changes.length);
  const notes = [];
  const options = [];

  changes.forEach((change, i) => {
    // A linear side puts its handle on the diagonal: average speed, one sixth of the way.
    const side = (type, ease) =>
      (type === "linear" ? { speed: change / duration, influence: LINEAR_INFLUENCE } : ease);
    const outEase = side(from.outType, from.outEase[i]);
    const inEase = side(to.inType, to.inEase[i]);
    if (Math.abs(change) < NO_CHANGE) {
      const moves = Math.abs(outEase.speed) > NO_CHANGE || Math.abs(inEase.speed) > NO_CHANGE;
      if (moves) notes.push(`${labels[i]} starts and ends at the same value but moves between: no curve.`);
      return;
    }
    const exact = easeToCurve(outEase, inEase, duration, change);
    const curve = Object.fromEntries(KEYS.map((key) => [key, round(exact[key], 6)]));
    if (curveErrors(curve).length > 0) {
      notes.push(`${labels[i]} is steeper than the editor can show.`);
      return;
    }
    options.push({ label: labels[i], curve, dimensions: [i] });
  });

  if (options.length === 0) {
    return { options, notes, reason: notes.length ? "No curve can be shown." : "The value does not change." };
  }
  if (options.length > 1 && options.every((option) => alike(option.curve, options[0].curve))) {
    return {
      options: [{ label: "All", curve: options[0].curve, dimensions: options.flatMap((o) => o.dimensions) }],
      notes,
      reason: null,
    };
  }
  return { options, notes, reason: null };
}

/** Times at which to ask After Effects for the values of a segment. */
export const sampleTimes = ({ from, to }) =>
  SAMPLE_FRACTIONS.map((fraction) => from.time + (to.time - from.time) * fraction);

/**
 * Largest difference between a curve and the values After Effects reported at sampleTimes(),
 * as a share of the segment's change. `matches` tells whether it is within tolerance.
 */
export function compareWithSamples(property, { from, to }, option, values) {
  const spatial = isSpatial(property.valueType);
  const expected = sampleSegment(from, to, option.curve, spatial);
  const changes = valueChanges(from, to, spatial);
  let error = 0;
  expected.forEach((sample, n) => {
    if (spatial) {
      const distance = Math.hypot(...sample.value.map((v, i) => values[n][i] - v));
      if (changes[0] > NO_CHANGE) error = Math.max(error, distance / changes[0]);
      return;
    }
    for (const i of option.dimensions) {
      const wanted = Array.isArray(sample.value) ? sample.value[i] : sample.value;
      const actual = Array.isArray(values[n]) ? values[n][i] : values[n];
      error = Math.max(error, Math.abs(actual - wanted) / Math.abs(changes[i]));
    }
  });
  return { error, matches: error <= TOLERANCE };
}
