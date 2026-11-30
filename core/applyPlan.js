/**
 * Decides exactly what Apply will write. Nothing here touches After Effects:
 * host/apply.jsx checks the plan against the project and carries it out.
 */
import { curveToEase, sampleSegment, valueChanges } from "./easeConversion.js";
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
 * Nothing moves before a property's first keyframe or after its last one. A Linear side there
 * is made Bezier too, with its own numbers, so the keyframe gets the usual hourglass icon.
 */
function tidyOuterSides(change, totalKeys) {
  const { index, expected } = change;
  if (index === 1 && expected.inType === "linear") change.inEase = expected.inEase;
  if (index === totalKeys && expected.outType === "linear") change.outEase = expected.outEase;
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
    for (const change of changed.values()) tidyOuterSides(change, property.totalKeys);
    plan.properties.push({
      label: analysis.label,
      address: addressOf(property),
      spatial,
      totalKeys: property.totalKeys,
      keys: [...changed.values()],
      checks,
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
