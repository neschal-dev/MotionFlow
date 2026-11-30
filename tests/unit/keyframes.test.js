import { describe, expect, it } from "vitest";
import { analyzeProperty, analyzeSelection, easeLabels, propertyLabel } from "../../core/keyframes.js";

const key = (index, extra) => ({ index, time: index - 1, ...extra });
const property = (extra) => ({
  name: "Rotation", layer: { name: "L" }, path: [{ name: "Transform" }, { name: "Rotation" }],
  valueType: "OneD", hasExpression: false, dimensionsSeparated: false,
  selectedKeys: [1, 2], keys: [key(1), key(2)], ...extra,
});

describe("analyzeProperty", () => {
  it("builds segments between neighbouring selected keys", () => {
    const result = analyzeProperty(property({ selectedKeys: [1, 2, 3], keys: [key(1), key(2), key(3)] }), 1 / 30);
    expect(result.reason).toBeNull();
    expect(result.segments.map((s) => [s.from.index, s.to.index])).toEqual([[1, 2], [2, 3]]);
    expect(result.segments[0].frames).toBeCloseTo(30, 9);
  });

  it("reports gaps and does not bridge them", () => {
    const result = analyzeProperty(property({ selectedKeys: [1, 2, 4], keys: [key(1), key(2), key(4)] }), 1);
    expect(result.segments).toHaveLength(1);
    expect(result.gaps).toEqual(["Keyframes 2 and 4 are not neighbours."]);
    const none = analyzeProperty(property({ selectedKeys: [1, 3], keys: [key(1), key(3)] }), 1);
    expect(none.reason).toMatch(/neighbours/);
  });

  it.each([
    [{ readError: "x" }, /Could not be read: x/],
    [{ hasExpression: true }, /expression/],
    [{ dimensionsSeparated: true, keys: [] }, /separated/],
    [{ valueType: "COLOR", keys: [] }, /Color is not supported/],
    [{ selectedKeys: [1], keys: [key(1)] }, /at least two/],
  ])("skips %j with a reason", (extra, message) => {
    const result = analyzeProperty(property(extra), 1);
    expect(result.reason).toMatch(message);
    expect(result.segments).toEqual([]);
  });

  it("skips segments touching a roving key", () => {
    const keys = [key(1), key(2, { roving: true }), key(3), key(4)];
    const result = analyzeProperty(property({ valueType: "ThreeD_SPATIAL", selectedKeys: [1, 2, 3, 4], keys }), 1);
    expect(result.segments.map((s) => Boolean(s.reason))).toEqual([true, true, false]);
  });
});

describe("analyzeSelection", () => {
  it("counts ready and skipped items", () => {
    const result = analyzeSelection({
      composition: { name: "C", frameDuration: 1 }, selectedWithoutKeys: 0,
      properties: [property(), property({ hasExpression: true })],
    });
    expect(result).toMatchObject({ readySegments: 1, skippedSegments: 0, skippedProperties: 1 });
  });

  it("labels properties and ease entries", () => {
    expect(propertyLabel(property())).toBe("L › Transform › Rotation");
    expect(propertyLabel({ name: "Broken" })).toBe("Broken");
    expect(easeLabels("ThreeD_SPATIAL", 1)).toEqual(["Path"]);
    expect(easeLabels("ThreeD", 3)).toEqual(["X", "Y", "Z"]);
    expect(easeLabels("OneD", 1)).toEqual(["Value"]);
  });
});
