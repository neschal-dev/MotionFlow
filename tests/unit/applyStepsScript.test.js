/** Dry run of tests/ae/apply-steps-test.jsx against our model of After Effects. */
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { describe, expect, it } from "vitest";
import { buildPlan } from "../../core/applyPlan.js";
import { createHost, readHost } from "./fakeAe.js";
import { install } from "./fakeAnimation.js";

const script = readFileSync(new URL("../ae/apply-steps-test.jsx", import.meta.url), "utf8");

function run({ answers = () => true, items = 0 } = {}) {
  const context = createHost();
  vm.runInContext(`(${install.toString()})(this)`, context);
  const out = { log: "", alerts: [], questions: [], snapshots: [], plans: [], removed: false };

  context.Folder = { desktop: { fsName: "/desktop" } };
  context.File = class {
    constructor(path) {
      this.fsName = path;
      this.exists = true;
    }
    get parent() {
      const up = () => ({ fsName: "/repo", get parent() { return up(); } });
      return this.fsName.endsWith(".jsx") ? up() : { fsName: "host" };
    }
    open(mode) {
      if (mode === "w") out.log = "";
      return true;
    }
    writeln(text) { out.log += `${text}\n`; }
    close() {}
  };

  // A layer with one Rotation property that accepts new keyframes.
  vm.runInContext(`this.makeLayer = function (list) {
    var layer = { name: "", id: 7, index: 1, stretch: 100, propertyDepth: 0 };
    var group = { name: "Transform", matchName: "ADBE Transform Group", propertyIndex: 1, propertyDepth: 1, parentProperty: layer };
    var prop = animatedProperty({ name: "Rotate Z", keys: [{ time: 0, value: 0 }], selected: [] });
    var keys = prop.keys, picked = [];
    keys.length = 0;
    Object.assign(prop, { matchName: "ADBE Rotate Z", propertyIndex: 1, propertyDepth: 2, parentProperty: group });
    Object.defineProperty(prop, "selectedKeys", { get: function () { return picked.slice(); } });
    prop.setValuesAtTimes = function (times, values) {
      times.forEach(function (time, i) {
        keys.push({ time: time, value: values[i], inType: 12, outType: 12, continuous: false, auto: false, roving: false,
          inEase: [{ speed: 0, influence: 16.666667 }], outEase: [{ speed: 0, influence: 16.666667 }] });
      });
    };
    prop.setSelectedAtKey = function (i) { picked.push(i); };
    group.property = function () { return prop; };
    layer.property = function () { return group; };
    layer.remove = function () { list.length = 0; };
    list.push({ layer: layer, prop: prop });
    return layer;
  };`, context);

  const layers = [];
  const addComp = () => {
    const comp = Object.assign(new context.CompItem(), {
      id: 1, name: "test", frameDuration: 1 / 30, openInViewer() {},
      remove() { out.removed = true; },
      layers: { addShape: () => context.makeLayer(layers) },
      layer: () => layers[0].layer,
    });
    Object.defineProperty(comp, "numLayers", { get: () => layers.length });
    Object.defineProperty(comp, "selectedProperties", { get: () => layers.map((l) => l.prop) });
    context.app.project.activeItem = comp;
    return comp;
  };
  context.app.project = { numItems: items, activeItem: null, items: { addComp } };
  context.alert = (text) => out.alerts.push(text);
  context.confirm = (text) => {
    out.questions.push(text);
    return answers(out.questions.length);
  };
  context.$ = {
    global: context,
    os: "test",
    fileName: "/repo/tests/ae/apply-steps-test.jsx",
    evalFile(file) {
      const name = file.fsName.split("/").pop();
      vm.runInContext(readHost(name), context);
      if (name !== "main.jsx") return;
      // Records what the script reads and sends.
      const real = context.MotionFlow.dispatch;
      context.MotionFlow.dispatch = (command, payload) => {
        const reply = real(command, payload);
        if (command === "readSelection") out.snapshots.push(JSON.parse(reply).data);
        if (command === "applyPlan") out.plans.push(JSON.parse(JSON.stringify(payload)));
        return reply;
      };
    },
  };
  // main.jsx finds its folder from $.fileName while it loads.
  const load = context.$.evalFile.bind(context.$);
  context.$.evalFile = (file) => {
    const before = context.$.fileName;
    context.$.fileName = file.fsName;
    load(file);
    context.$.fileName = before;
  };
  vm.runInContext(script, context);
  return { ...out, context };
}

describe("apply-steps-test.jsx", () => {
  it("passes every size and logs each step", () => {
    const result = run();
    expect(result.alerts[0]).not.toContain("FAILED");
    for (const size of [10, 50, 100, 250, 500]) expect(result.alerts[0]).toContain(`${size} keyframes: PASSED`);
    expect(result.questions).toHaveLength(5);
    expect(result.log).toContain("restore check passed");
    expect(result.log).toContain("apply: write key 500");
    expect(result.log.trim().split("\n").at(-1)).toContain("test script finished");
    expect(result.removed).toBe(true);
    // The panel must not keep logging afterwards.
    expect(result.context.MotionFlow.trace.toString()).not.toContain("log");
  });

  it("sends the same plan as the panel would", () => {
    const result = run({ answers: (n) => n < 2 });
    const expected = buildPlan(result.snapshots[0], { x1: 0.33, y1: 0, x2: 0.67, y2: 1 });
    const sent = result.plans.at(-1);
    expect(sent.compositionId).toBe(expected.compositionId);
    // The curve math is written twice, so numbers may differ in the last digits.
    const rounded = (value) => JSON.parse(JSON.stringify(value),
      (_, item) => (typeof item === "number" ? Number(item.toFixed(9)) : item));
    expect(rounded({ ...sent.properties[0], label: expected.properties[0].label })).toEqual(
      rounded(expected.properties[0]));
  });

  it("stops when asked to", () => {
    const result = run({ answers: (n) => n < 2 });
    expect(result.alerts[0]).toContain("Stopped before 50 keyframes.");
    expect(result.log).not.toContain("---- 50 keyframes");
  });

  it("does nothing in a project that has items, or when cancelled", () => {
    expect(run({ items: 2 }).log).toBe("");
    const cancelled = run({ answers: () => false });
    expect(cancelled.log).toContain("cancelled before starting");
    expect(cancelled.snapshots).toHaveLength(0);
  });

  it("starts no other programs", () => {
    expect(script).not.toMatch(/callSystem|\.execute\(/);
  });
});
