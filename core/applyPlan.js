/**
 * Decides exactly what Apply will write. Nothing here touches After Effects:
 * host/apply.jsx checks the plan against the project and carries it out.
 */
import { curveToEase, linearEase, sampleSegment, valueChanges } from "./easeConversion.js";
import { isMonotonic, progressExtent } from "./curveMath.js";
import { analyzeProperty, isSpatial } from "./keyframes.js";
import { curveErrors } from "./validation.js";

/** Why this curve cannot be applied to anything, or null. */
export function curveBlocker(curve) {
  if (curveErrors(curve).length > 0) return "The curve is not valid.";
  if (curve.x1 < 0.001 || curve.x2 > 0.999) {
    return "After Effects needs X1 to be at least 0.001 and X2 at most 0.999.";
  }
  return null;
}

/** How the host finds the property again. */
export const addressOf = (property) => ({
  layerId: property.layer.id,
  layerIndex: property.layer.index,
  layerName: property.layer.name,
  path: property.path,
});

/** Only used to get sample times and tolerances for motion that must not change. */
const STRAIGHT = Object.freeze({ x1: 0.25, y1: 0.25, x2: 0.75, y2: 0.75 });

const PATH_REASON =
  "This curve overshoots or reverses, which a motion path cannot do. Separate the dimensions to apply it.";

/** Whether the curve takes a value past the property's own minimum or maximum. */
function passesLimit(property, from, changes, curve) {
  const extent = progressExtent(curve);
  const pick = (value, i) => (Array.isArray(value) ? value[i] : value);
  return changes.some((change, i) => {
    const start = pick(from.value, i);
    const ends = [start + change * extent.min, start + change * extent.max];
    const margin = Math.abs(change) * 1e-6;
    return (property.min !== undefined && Math.min(...ends) < pick(property.min, i) - margin) ||
      (property.max !== undefined && Math.max(...ends) > pick(property.max, i) + margin);
  });
}

/**
 * Gives every written keyframe the usual hourglass icon: a Linear side outside the selected
 * segments becomes Bezier without changing any motion. Returns the times at which the host
 * must find the same values before and after.
 */
function makeOuterSidesBezier(property, changed, spatial) {
  const known = new Map([...property.keys, ...(property.neighbours ?? [])].map((key) => [key.index, key]));
  const keep = [];
  for (const change of changed.values()) {
    const { index, expected } = change;
    for (const [side, step] of [["in", -1], ["out", 1]]) {
      const ease = `${side}Ease`;
      if (change[ease] || expected[`${side}Type`] !== "linear") continue;
      // Nothing moves before the first keyframe or after the last one.
      if (index + step < 1 || index + step > property.totalKeys) {
        change[ease] = expected[ease];
        continue;
      }
      const other = known.get(index + step);
      // Easing beside a roving keyframe could move it in time, so that side stays Linear.
      if (!other || other.roving) continue;
      const [from, to] = step < 0 ? [other, expected] : [expected, other];
      const straight = linearEase(from, to, spatial);
      if (straight.length !== expected[ease].length) continue;
      change[ease] = straight;
      const samples = sampleSegment(from, to, STRAIGHT, spatial);
      keep.push(...samples.map(({ time, tolerance }) => ({ time, tolerance })));
    }
  }
  return keep;
}

function planProperty(property, analysis, curve, plan) {
  const spatial = isSpatial(property.valueType);
  const changed = new Map();
  const checks = [];
  const entry = (key) => {
    if (!changed.has(key.index)) {
      changed.set(key.index, { index: key.index, expected: key, inEase: null, outEase: null });
    }
    return changed.get(key.index);
  };

  for (const { from, to, reason } of analysis.segments) {
    const label = `${analysis.label}, keys ${from.index} → ${to.index}`;
    const duration = to.time - from.time;
    const problem = reason ?? (spatial && !isMonotonic(curve) ? PATH_REASON : null);
    if (problem) {
      plan.skipped.push({ label, reason: problem });
      continue;
    }
    const changes = valueChanges(from, to, spatial);
    if (!(duration > 0) || changes.length !== from.outEase.length || changes.length !== to.inEase.length) {
      plan.skipped.push({ label, reason: "After Effects reported data that cannot be eased." });
      continue;
    }
    const eases = changes.map((change) => curveToEase(curve, duration, change));
    if (!spatial && passesLimit(property, from, changes, curve)) {
      plan.limited.push({
        label,
        reason: "The curve goes past this property's limit, so the value may stop at the limit.",
      });
    }
    entry(from).outEase = eases.map((ease) => ease.out);
    entry(to).inEase = eases.map((ease) => ease.in);
    checks.push(...sampleSegment(from, to, curve, spatial));
    plan.segmentCount++;
    if (from.outType === "hold") plan.holdCount++;
  }

  if (changed.size > 0) {
    const keep = makeOuterSidesBezier(property, changed, spatial);
    plan.properties.push({
      label: analysis.label,
      address: addressOf(property),
      spatial,
      totalKeys: property.totalKeys,
      keys: [...changed.values()],
      checks,
      keep,
    });
  }
}

/** snapshot: the data of readSelection. Returns what to write and what is left out, with reasons. */
export function buildPlan(snapshot, curve) {
  const blocker = curveBlocker(curve);
  if (blocker) throw new Error(blocker);

  const plan = {
    compositionId: snapshot.composition.id,
    properties: [],
    segmentCount: 0,
    holdCount: 0,
    limited: [],
    skipped: [],
  };
  for (const property of snapshot.properties) {
    const analysis = analyzeProperty(property, snapshot.composition.frameDuration);
    if (analysis.reason) {
      plan.skipped.push({ label: analysis.label, reason: analysis.reason });
      continue;
    }
    for (const gap of analysis.gaps) plan.skipped.push({ label: analysis.label, reason: gap });
    planProperty(property, analysis, curve, plan);
  }
  return plan;
}
