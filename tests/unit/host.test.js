import { readFileSync, readdirSync } from "node:fs";
import { parse } from "acorn";
import { describe, expect, it } from "vitest";
import { KeyframeInterpolationType, PropertyType, fakeProperty, loadHost, readHost } from "./fakeAe.js";

const comp = (extra) => (CompItem) =>
  Object.assign(new CompItem(), { id: 1, name: "Comp 1", width: 1920, height: 1080, frameRate: 60, frameDuration: 1 / 60, selectedLayers: [], selectedProperties: [], ...extra });

const call = (host, name) => JSON.parse(host.dispatch(name, {}));
const twoKeys = [{ time: 0, value: 0 }, { time: 1, value: 90 }];
const read = (...properties) => call(loadHost(comp({ selectedProperties: properties })), "readSelection").data;

describe("host scripts", () => {
  it.each(readdirSync(new URL("../../host/", import.meta.url)))("%s parses as ES3", (name) => {
    expect(() => parse(readHost(name), { ecmaVersion: 3 })).not.toThrow();
  });

  it.each(readdirSync(new URL("../ae/", import.meta.url)).filter((f) => f.endsWith(".jsx")))(
    "After Effects script %s parses as ES3", (name) => {
      const source = readFileSync(new URL(`../ae/${name}`, import.meta.url), "utf8");
      expect(() => parse(source, { ecmaVersion: 3 })).not.toThrow();
    });
});

describe("getHostInfo", () => {
  it("returns null composition when none is active", () => {
    expect(call(loadHost(), "getHostInfo")).toEqual({ ok: true, data: { appVersion: "25.0x1", composition: null } });
  });

  it("describes the active composition and escapes its name", () => {
    const name = 'Comp "1" \\ \n   é';
    const reply = call(loadHost(comp({ name, frameRate: 29.97, selectedLayers: [{}] })), "getHostInfo");
    expect(reply.data.composition).toEqual({ name, width: 1920, height: 1080, frameRate: 29.97, selectedLayerCount: 1 });
  });

  it("rejects unknown commands", () => {
    expect(call(loadHost(), "toString").error.code).toBe("UNKNOWN_COMMAND");
  });
});

describe("readSelection", () => {
  it("needs a composition", () => {
    expect(call(loadHost(), "readSelection").error.code).toBe("NO_COMPOSITION");
  });

  it("reads selected keys with ease, location and sorted indices", () => {
    const keys = [
      { time: 0, value: 0, outType: KeyframeInterpolationType.HOLD, outEase: [{ speed: 5, influence: 40 }] },
      { time: 1, value: 90, inType: KeyframeInterpolationType.LINEAR },
    ];
    const [property] = read(fakeProperty({ keys, selected: [2, 1] })).properties;
    expect(property.selectedKeys).toEqual([1, 2]);
    expect(property.layer).toEqual({ id: 7, index: 1, name: "Layer 1", stretch: 100 });
    expect(property.path.map((step) => step.name)).toEqual(["Transform", "Rotation"]);
    expect(property.keys[0]).toMatchObject({ index: 1, value: 0, outType: "hold", outEase: [{ speed: 5, influence: 40 }] });
    expect(property.keys[1].inType).toBe("linear");
    expect(property.keys[0]).not.toHaveProperty("roving");
  });

  it("adds spatial data only to spatial properties", () => {
    const [property] = read(fakeProperty({ type: "ThreeD_SPATIAL", keys: twoKeys, selected: [1, 2] })).properties;
    expect(property.keys[0]).toMatchObject({ roving: false, inTangent: [0, 0, 0], spatialAutoBezier: false });
  });

  it("does not read keys of unsupported or separated properties", () => {
    const data = read(
      fakeProperty({ type: "COLOR", keys: twoKeys, selected: [1, 2] }),
      fakeProperty({ type: "ThreeD_SPATIAL", keys: twoKeys, selected: [1, 2], isSeparationLeader: true, dimensionsSeparated: true }),
    );
    expect(data.properties.map((p) => p.keys)).toEqual([[], []]);
  });

  it("skips groups and counts properties without selected keys", () => {
    const data = read({ propertyType: PropertyType.NAMED_GROUP }, fakeProperty({ keys: twoKeys }));
    expect(data).toMatchObject({ properties: [], selectedWithoutKeys: 1 });
  });

  it("keeps other results when one property fails", () => {
    const broken = fakeProperty({ keys: twoKeys, selected: [1], keyTime: () => { throw new Error("boom"); } });
    const data = read(broken, fakeProperty({ keys: twoKeys, selected: [1, 2] }));
    expect(data.properties[0].readError).toBe("boom");
    expect(data.properties[1].keys).toHaveLength(2);
  });
});
