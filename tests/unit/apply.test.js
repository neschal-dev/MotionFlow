/** Panel logic, bridge and host scripts together, against a fake After Effects. */
import vm from "node:vm";
import { describe, expect, it } from "vitest";
import { createBridge } from "../../client/services/afterEffectsBridge.js";
import { addressOf, buildPlan } from "../../core/applyPlan.js";
import { progressAtTime } from "../../core/bezier.js";
import { compareWithSamples, inspectSegment, sampleTimes } from "../../core/inspect.js";
import { analyzeSelection, isSpatial } from "../../core/keyframes.js";
import { createHost } from "./fakeAe.js";
import { install } from "./fakeAnimation.js";

const LINEAR = 11, BEZIER = 12, HOLD = 13;
const EASE = { x1: 0.33, y1: 0, x2: 0.67, y2: 1 };
const SNAPPY = { x1: 0.9, y1: 0.05, x2: 0.1, y2: 0.95 };
const OVERSHOOT = { x1: 0.34, y1: 1.56, x2: 0.64, y2: 1 };

/** definitions: options for animatedProperty, written as plain data. */
function setup(...definitions) {
  const context = createHost();
  vm.runInContext(`(${install.toString()})(this)`, context);
  context.definitions = vm.runInContext(`(${JSON.stringify(definitions)})`, context);
  vm.runInContext("fakeComposition(definitions.map(animatedProperty))", context);
  const bridge = createBridge({
    extensionPath: "ext",
    evalScript: (script, done) => done(String(vm.runInContext(script, context))),
  });
  const properties = context.app.project.activeItem.selectedProperties;
  const read = () => bridge.call("readSelection");
  const apply = async (curve, snapshot) => {
    const plan = buildPlan(snapshot ?? (await read()), curve);
    const { compositionId, properties: items } = plan;
    return { plan, result: await bridge.call("applyPlan", { compositionId, properties: items }) };
  };
  const dump = () => JSON.parse(JSON.stringify(properties.map((p) => p.keys)));
  return { context, bridge, properties, read, apply, dump };
}

const rotation = (extra = {}) => ({
  keys: [{ time: 0, value: 0 }, { time: 1, value: 90 }, { time: 3, value: -30 }], ...extra,
});
const position = {
  name: "Position", type: "ThreeD_SPATIAL",
  keys: [
    { time: 0, value: [100, 500, 0], outTangent: [200, -400, 0] },
    { time: 2, value: [800, 500, 0], inTangent: [0, -400, 0] },
  ],
};
const scale = {
  name: "Scale", type: "ThreeD",
  keys: [{ time: 0, value: [100, 100, 100] }, { time: 1, value: [200, 50, 100] }],
};

/** Normalized progress of one number between two keys, compared with the curve. */
function expectCurve(property, curve, from, to, pick = (v) => v) {
  const a = property.keys[from], b = property.keys[to];
  for (let i = 1; i < 20; i++) {
    const value = pick(property.valueAtTime(a.time + ((b.time - a.time) * i) / 20));
    const progress = (value - pick(a.value)) / (pick(b.value) - pick(a.value));
    expect(progress).toBeCloseTo(progressAtTime(curve, i / 20), 5);
  }
}

describe("applying a curve", () => {
  it.each([["ease", EASE], ["snappy", SNAPPY], ["overshoot", OVERSHOOT]])(
    "makes adjacent segments follow the %s curve in one undo step", async (_name, curve) => {
      const ae = setup(rotation());
      const { result } = await ae.apply(curve);
      expect(result).toEqual({ properties: 1, keys: 3 });
      expectCurve(ae.properties[0], curve, 0, 1);
      expectCurve(ae.properties[0], curve, 1, 2);
      expect(ae.context.undo).toEqual({ open: 0, groups: ["MotionFlow: Apply curve"] });
    });

  it("makes both keys of a two key property Bezier on both sides, without changing the motion", async () => {
    const ae = setup({ keys: [{ time: 0, value: 0 }, { time: 1, value: 90 }] });
    const before = ae.dump()[0];
    await ae.apply(SNAPPY);
    const [first, last] = ae.dump()[0];
    expect([first.inType, first.outType, last.inType, last.outType]).toEqual([BEZIER, BEZIER, BEZIER, BEZIER]);
    expect([first.inEase, last.outEase]).toEqual([before[0].inEase, before[1].outEase]);
    expectCurve(ae.properties[0], SNAPPY, 0, 1);
  });

  it("keeps a Hold side after the last key", async () => {
    const keys = [{ time: 0, value: 0 }, { time: 1, value: 10 }, { time: 2, value: 30, outType: HOLD }];
    const ae = setup({ keys, selected: [2, 3] });
    await ae.apply(EASE);
    expect(ae.dump()[0][2].outType).toBe(HOLD);
  });

  /** Values across the segments before and after keys 2 and 3 of a four key property. */
  const outside = (property) => [0, 2].flatMap((s) => [0.1, 0.3, 0.5, 0.7, 0.9].map((f) => {
    const a = property.keys[s], b = property.keys[s + 1];
    return [property.valueAtTime(a.time + (b.time - a.time) * f)].flat();
  }));
  const bezierEnds = (keys, size) => {
    const ease = (speed) => Array.from({ length: size }, () => ({ speed, influence: 60 }));
    Object.assign(keys[0], { outType: BEZIER, outEase: ease(3) });
    Object.assign(keys[3], { inType: BEZIER, inEase: ease(7) });
    return keys;
  };
  const numbers = () => [0, 40, 100, 20].map((value, i) => ({ time: i, value }));
  // Curved paths around a straight middle segment, so its progress can be read from Y.
  const points = () => [[0, 0, 0], [300, 0, 0], [300, 300, 0], [600, 300, 0]].map((value, i) => ({
    time: i, value,
    outTangent: i === 1 ? [0, 0, 0] : [80, -90, 0],
    inTangent: i === 2 ? [0, 0, 0] : [-70, 40, 0],
  }));

  it.each([
    ["linear keys", { keys: numbers() }],
    ["Bezier far ends", { keys: bezierEnds(numbers(), 1) }],
    ["a motion path", { name: "Position", type: "ThreeD_SPATIAL", keys: bezierEnds(points(), 1) }],
  ])("makes selected keys Bezier on both sides without changing nearby motion: %s", async (_name, definition) => {
    const ae = setup({ ...definition, selected: [2, 3] });
    const before = outside(ae.properties[0]);
    const unselected = [ae.dump()[0][0], ae.dump()[0][3]];
    await ae.apply(SNAPPY);
    const after = ae.dump()[0];
    expect([1, 2].map((i) => [after[i].inType, after[i].outType])).toEqual([[BEZIER, BEZIER], [BEZIER, BEZIER]]);
    expect([after[0], after[3]]).toEqual(unselected);
    outside(ae.properties[0]).flat().forEach((value, i) => expect(value).toBeCloseTo(before.flat()[i], 2));
    expectCurve(ae.properties[0], SNAPPY, 1, 2, definition.type ? (v) => v[1] : undefined);
  });

  it("leaves a side beside a roving key Linear", async () => {
    const keys = points().map((k, i) => ({ ...k, roving: i === 1 }));
    const ae = setup({ name: "Position", type: "ThreeD_SPATIAL", keys, selected: [3, 4] });
    await ae.apply(EASE);
    expect(ae.dump()[0][2].inType).toBe(LINEAR);
  });

  it("restores everything if nearby motion would change", async () => {
    const ae = setup({ keys: numbers(), selected: [2, 3] });
    const property = ae.properties[0];
    const free = property.valueAtTime;
    property.valueAtTime = (t) => free(t) + (t < 1 && property.keys[1].inType === BEZIER ? 5 : 0);
    const before = ae.dump();
    await expect(ae.apply(EASE)).rejects.toMatchObject({
      code: "APPLY_FAILED", message: expect.stringContaining("outside your selection"),
    });
    expect(ae.dump()[0].map((k) => [k.inType, k.outType])).toEqual(before[0].map((k) => [k.inType, k.outType]));
  });

  it("eases each dimension from its own change", async () => {
    const ae = setup(scale);
    await ae.apply(SNAPPY);
    expectCurve(ae.properties[0], SNAPPY, 0, 1, (v) => v[0]);
    expectCurve(ae.properties[0], SNAPPY, 0, 1, (v) => v[1]);
    expect(ae.properties[0].valueAtTime(0.4)[2]).toBe(100);
  });

  it("eases distance along a curved motion path without changing the path", async () => {
    const ae = setup(position);
    const before = ae.dump();
    await ae.apply(SNAPPY);
    const [a, b] = ae.dump()[0];
    for (const field of ["time", "value", "inTangent", "outTangent"]) {
      expect([a[field], b[field]]).toEqual([before[0][0][field], before[0][1][field]]);
    }
  });

  it("changes only the inner sides and keeps linear, hold and unselected keys", async () => {
    const own = [{ speed: 7, influence: 25 }];
    const ae = setup({
      keys: [
        { time: 0, value: 0, inType: HOLD },
        { time: 1, value: 10, inType: BEZIER, inEase: own, outType: LINEAR },
        { time: 2, value: 20, outType: HOLD },
        { time: 3, value: 30, outEase: own },
      ],
      selected: [2, 3],
    });
    const before = ae.dump()[0];
    await ae.apply(EASE);
    const after = ae.dump()[0];
    expect(after[0]).toEqual(before[0]);
    expect(after[3]).toEqual(before[3]);
    expect([after[1].inType, after[1].inEase, after[1].outType]).toEqual([BEZIER, own, BEZIER]);
    expect([after[2].inType, after[2].outType]).toEqual([BEZIER, HOLD]);
  });

  it("turns continuity off on written keys only", async () => {
    const keys = rotation().keys.map((k) => ({ ...k, continuous: true, auto: true, inType: BEZIER, outType: BEZIER }));
    const ae = setup({ keys, selected: [1, 2] });
    await ae.apply(EASE);
    expect(ae.dump()[0].map((k) => [k.continuous, k.auto])).toEqual([[false, false], [false, false], [true, true]]);
  });

  it("writes nothing when a key changed after it was read", async () => {
    const ae = setup(rotation(), scale);
    const snapshot = await ae.read();
    ae.properties[1].keys[1].value = ae.properties[1].keys[1].value.map((v) => v + 1);
    const before = ae.dump();
    await expect(ae.apply(EASE, snapshot)).rejects.toMatchObject({ code: "SELECTION_CHANGED" });
    expect(ae.dump()).toEqual(before);
    expect(ae.context.undo.groups).toEqual([]);
  });

  it("restores every key when the motion does not match the curve", async () => {
    const keys = rotation().keys.map((k) => ({ ...k, continuous: true, inType: BEZIER, outType: LINEAR }));
    const ae = setup({ keys }, rotation());
    const before = ae.dump();
    ae.properties[1].valueAtTime = () => 12345;
    await expect(ae.apply(EASE)).rejects.toMatchObject({
      code: "APPLY_FAILED", message: expect.stringMatching(/match the curve.*Nothing was changed\.$/),
    });
    const after = ae.dump();
    expect(after.map((p) => p.map((k) => [k.inType, k.outType, k.continuous])))
      .toEqual(before.map((p) => p.map((k) => [k.inType, k.outType, k.continuous])));
    expect(after[0].map((k) => k.inEase)).toEqual(before[0].map((k) => k.inEase));
    expect(ae.context.undo.open).toBe(0);
  });

  it("restores after After Effects throws part way", async () => {
    const ae = setup(rotation(), scale);
    ae.properties[1].setTemporalEaseAtKey = () => { throw new Error("refused"); };
    const first = ae.dump()[0];
    // The key that threw was never changed, so nothing is left to repair.
    await expect(ae.apply(EASE)).rejects.toMatchObject({ code: "APPLY_FAILED" });
    expect(ae.dump()[0].map((k) => k.outType)).toEqual(first.map((k) => k.outType));
  });

  it("says so when a key cannot be put back", async () => {
    const ae = setup(rotation());
    const property = ae.properties[0];
    const set = property.setTemporalEaseAtKey;
    let calls = 0;
    property.setTemporalEaseAtKey = (...args) => {
      if (++calls > 3) throw new Error("refused");
      set(...args);
    };
    property.valueAtTime = () => 12345;
    await expect(ae.apply(EASE)).rejects.toMatchObject({
      code: "RESTORE_FAILED", message: expect.stringContaining("Edit > Undo"),
    });
  });

  it("writes nothing when keys were deselected after reading", async () => {
    const ae = setup(rotation());
    const snapshot = await ae.read();
    ae.properties[0].selectedKeys = [1];
    const before = ae.dump();
    await expect(ae.apply(EASE, snapshot)).rejects.toMatchObject({ code: "SELECTION_CHANGED" });
    expect(ae.dump()).toEqual(before);
  });

  it("fails and says so if an unplanned key changes", async () => {
    const ae = setup({ ...rotation(), selected: [1, 2] });
    const property = ae.properties[0];
    const set = property.setTemporalEaseAtKey;
    property.setTemporalEaseAtKey = (...args) => {
      set(...args);
      property.keys[2].time = 3.5;
    };
    await expect(ae.apply(EASE)).rejects.toMatchObject({
      code: "RESTORE_FAILED", message: expect.stringContaining("also changed keyframe 3"),
    });
  });

  it("skips properties that only allow Hold keyframes", async () => {
    const ae = setup(rotation());
    ae.properties[0].isInterpolationTypeValid = () => false;
    const { plan } = await ae.apply(EASE);
    expect(plan.segmentCount).toBe(0);
    expect(plan.skipped[0].reason).toMatch(/Hold/);
  });

  it("accepts an overshoot that stops at a property limit", async () => {
    const ae = setup({ keys: [{ time: 0, value: 0 }, { time: 1, value: 100 }] });
    const property = ae.properties[0];
    const free = property.valueAtTime;
    Object.assign(property, { hasMax: true, maxValue: 100, valueAtTime: (t) => Math.min(100, free(t)) });
    const { plan } = await ae.apply(OVERSHOOT);
    expect(plan.limited).toHaveLength(1);
  });

  it("leaves motion paths alone when the curve overshoots, and says why", async () => {
    const ae = setup(position, rotation());
    const before = ae.dump()[0];
    const { plan } = await ae.apply(OVERSHOOT);
    expect(plan.skipped).toEqual([{ label: expect.stringContaining("Position, keys 1 → 2"), reason: expect.stringContaining("motion path") }]);
    expect(plan.properties).toHaveLength(1);
    expect(ae.dump()[0]).toEqual(before);
  });

  it("handles a thousand keys", async () => {
    const keys = Array.from({ length: 1000 }, (_, i) => ({ time: i / 30, value: (i * 37) % 101 }));
    const ae = setup({ keys });
    const { plan } = await ae.apply(EASE);
    expect(plan.segmentCount).toBe(999);
  });
});

describe("reading a curve back", () => {
  async function inspect(ae) {
    const snapshot = await ae.read();
    const [property] = analyzeSelection(snapshot).properties;
    const segment = property.segments[0];
    const inspection = inspectSegment(property.source, segment);
    return { snapshot, property: property.source, segment, inspection };
  }

  async function compare(ae, { snapshot, property, segment }, option) {
    const { values } = await ae.bridge.call("sampleValues", {
      compositionId: snapshot.composition.id, address: addressOf(property), spatial: isSpatial(property.valueType),
      totalKeys: property.totalKeys, keys: [segment.from, segment.to].map((k) => ({ index: k.index, expected: k })),
      times: sampleTimes(segment),
    });
    return compareWithSamples(property, segment, option, values);
  }

  it.each([["rotation", rotation()], ["scale", scale], ["position", position]])(
    "recovers the applied curve on %s and confirms it", async (_name, definition) => {
      const ae = setup(definition);
      await ae.apply(SNAPPY);
      const found = await inspect(ae);
      expect(found.inspection.options).toHaveLength(1);
      for (const key of ["x1", "y1", "x2", "y2"]) {
        expect(found.inspection.options[0].curve[key]).toBeCloseTo(SNAPPY[key], 5);
      }
      expect((await compare(ae, found, found.inspection.options[0])).matches).toBe(true);
    });

  it("shows linear keys as a straight line", async () => {
    const ae = setup(rotation());
    const found = await inspect(ae);
    const [option] = found.inspection.options;
    expect(option.curve.y1).toBeCloseTo(option.curve.x1, 5);
    expect((await compare(ae, found, option)).matches).toBe(true);
  });

  it("combines a linear side with a Bezier side", async () => {
    const ae = setup(rotation());
    await ae.apply(SNAPPY);
    ae.properties[0].keys[0].outType = LINEAR;
    const found = await inspect(ae);
    const [option] = found.inspection.options;
    expect(option.curve.x1).toBeCloseTo(1 / 6, 5);
    expect(option.curve.x2).toBeCloseTo(SNAPPY.x2, 5);
    expect((await compare(ae, found, option)).matches).toBe(true);
  });

  it("reports a curve that does not match After Effects as approximate", async () => {
    const ae = setup(rotation());
    await ae.apply(EASE);
    const found = await inspect(ae);
    const result = await compare(ae, found, { ...found.inspection.options[0], curve: SNAPPY });
    expect(result.matches).toBe(false);
  });

  it("offers each dimension when their curves differ", async () => {
    const ae = setup(scale);
    await ae.apply(EASE);
    ae.properties[0].keys[0].outEase[1].influence = 80;
    const { inspection } = await inspect(ae);
    expect(inspection.options.map((o) => o.label)).toEqual(["X", "Y"]);
  });

  it.each([
    ["hold", { keys: [{ time: 0, value: 0, outType: HOLD }, { time: 1, value: 5 }] }, /Hold/],
    ["no change", { keys: [{ time: 0, value: 5 }, { time: 1, value: 5 }] }, /does not change/],
  ])("says why there is no curve: %s", async (_name, definition, reason) => {
    const { inspection } = await inspect(setup(definition));
    expect(inspection.options).toEqual([]);
    expect(inspection.reason).toMatch(reason);
  });
});
