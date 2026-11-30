/** Turns a host selection snapshot into what can and cannot be eased, with reasons. */

const AXES = ["X", "Y", "Z"];

const TYPE_NAMES = {
  COLOR: "Color",
  SHAPE: "Mask or shape path",
  TEXT_DOCUMENT: "Source Text",
  CUSTOM_VALUE: "Custom value",
  MARKER: "Marker",
  LAYER_INDEX: "Layer reference",
  MASK_INDEX: "Mask reference",
  NO_VALUE: "Property without a value",
  UNKNOWN: "Unknown property type",
};

const SUPPORTED = new Set(["OneD", "TwoD", "ThreeD", "TwoD_SPATIAL", "ThreeD_SPATIAL"]);

export const isSpatial = (valueType) => valueType.endsWith("_SPATIAL");

/** "Shape Layer 1 › Transform › Position" */
export function propertyLabel(property) {
  if (!property.path) return property.name;
  return [property.layer.name, ...property.path.map((step) => step.name)].join(" › ");
}

/** Name of each ease entry: spatial properties have one, along the motion path. */
export function easeLabels(valueType, count) {
  if (isSpatial(valueType)) return ["Path"];
  return count === 1 ? ["Value"] : AXES.slice(0, count);
}

/** Why the whole property cannot be eased, or null. */
function propertyBlocker(property) {
  if (property.readError) return `Could not be read: ${property.readError}`;
  if (property.hasExpression) return "Has an expression. Disable it to ease these keyframes.";
  if (property.dimensionsSeparated) {
    return "Dimensions are separated. Select keyframes on the X, Y or Z property.";
  }
  if (!SUPPORTED.has(property.valueType)) {
    return `${TYPE_NAMES[property.valueType] ?? property.valueType} is not supported yet.`;
  }
  if (property.bezierAllowed === false) return "Only allows Hold keyframes, so it cannot be eased.";
  if (property.selectedKeys.length < 2) return "Select at least two neighbouring keyframes.";
  return null;
}

/** A segment is the motion between two neighbouring keyframes that are both selected. */
export function analyzeProperty(property, frameDuration) {
  const result = {
    label: propertyLabel(property),
    valueType: property.valueType ?? "UNKNOWN",
    reason: propertyBlocker(property),
    source: property,
    segments: [],
    gaps: [],
  };
  if (result.reason) return result;

  const { keys } = property;
  for (let i = 1; i < keys.length; i++) {
    const from = keys[i - 1];
    const to = keys[i];
    if (to.index !== from.index + 1) {
      result.gaps.push(`Keyframes ${from.index} and ${to.index} are not neighbours.`);
      continue;
    }
    result.segments.push({
      from,
      to,
      frames: (to.time - from.time) / frameDuration,
      // Easing next to a roving keyframe would move it in time.
      reason: from.roving || to.roving ? "Uses a roving keyframe, whose timing easing would change." : null,
    });
  }
  if (result.segments.length === 0) result.reason = "No two selected keyframes are neighbours.";
  return result;
}

export function analyzeSelection(snapshot) {
  const { frameDuration } = snapshot.composition;
  const properties = snapshot.properties.map((property) => analyzeProperty(property, frameDuration));
  const segments = properties.flatMap((property) => property.segments);
  return {
    compositionId: snapshot.composition.id,
    compositionName: snapshot.composition.name,
    properties,
    readySegments: segments.filter((segment) => !segment.reason).length,
    skippedSegments: segments.filter((segment) => segment.reason).length,
    skippedProperties: properties.filter((property) => property.reason).length,
    selectedWithoutKeys: snapshot.selectedWithoutKeys,
  };
}
