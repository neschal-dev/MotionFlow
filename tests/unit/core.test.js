import { describe, expect, it } from "vitest";
import { component, componentSlope, pointAt, progressAtTime, solveTForX } from "../../core/bezier.js";
import { createViewport, graphRange, progressExtent, svgPath } from "../../core/curveMath.js";
import { DEFAULT_CURVE, clampHandle, compatibilityNotes, curveErrors, nudge, parseCoordinate } from "../../core/validation.js";

const curve = (x1, y1, x2, y2) => ({ x1, y1, x2, y2 });

// Deterministic pseudo-random curves, so failures are repeatable.
let seed = 7;
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const many = Array.from({ length: 500 }, () => curve(random(), random() * 4 - 1.5, random(), random() * 4 - 1.5));
const edges = [curve(0, 0, 1, 1), curve(1, 0, 0, 1), curve(0, 1, 0, 1), curve(1, 0, 1, 1), curve(0, 10, 1, -10)];

describe("bezier", () => {
  it("has fixed end points", () => {
    for (const c of many) {
      expect(pointAt(c, 0)).toEqual({ x: 0, y: 0 });
      expect(pointAt(c, 1)).toEqual({ x: 1, y: 1 });
    }
  });

  it("is linear when the handles lie on the diagonal", () => {
    for (const x of [0, 0.1, 0.37, 0.5, 0.9, 1]) {
      expect(progressAtTime(curve(0.2, 0.2, 0.7, 0.7), x)).toBeCloseTo(x, 9);
    }
  });

  it("solves t for x, including flat slopes", () => {
    for (const c of [...many, ...edges]) {
      for (let i = 0; i <= 50; i++) {
        const x = i / 50;
        expect(Math.abs(component(c.x1, c.x2, solveTForX(c, x)) - x)).toBeLessThan(1e-9);
      }
    }
  });

  it("matches a symmetric curve at its middle", () => {
    expect(progressAtTime(curve(0.42, 0, 0.58, 1), 0.5)).toBeCloseTo(0.5, 9);
  });

  it("has a slope that matches a finite difference", () => {
    const h = 1e-6;
    for (const t of [0.1, 0.5, 0.8]) {
      const numeric = (component(0.3, 1.4, t + h) - component(0.3, 1.4, t - h)) / (2 * h);
      expect(componentSlope(0.3, 1.4, t)).toBeCloseTo(numeric, 5);
    }
  });

  it("clamps time outside 0..1", () => {
    expect(progressAtTime(DEFAULT_CURVE, -1)).toBe(0);
    expect(progressAtTime(DEFAULT_CURVE, 2)).toBe(1);
  });
});

describe("curveMath", () => {
  it("finds the exact progress extent", () => {
    for (const c of many.slice(0, 100)) {
      const samples = Array.from({ length: 4001 }, (_, i) => component(c.y1, c.y2, i / 4000));
      const { min, max } = progressExtent(c);
      expect(min).toBeCloseTo(Math.min(...samples), 5);
      expect(max).toBeCloseTo(Math.max(...samples), 5);
    }
  });

  it("keeps handles inside the graph range", () => {
    for (const c of many) {
      const range = graphRange(c);
      expect(range.min).toBeLessThan(Math.min(c.y1, c.y2));
      expect(range.max).toBeGreaterThan(Math.max(c.y1, c.y2));
    }
  });

  it("converts to screen coordinates and back", () => {
    const view = createViewport({ width: 300, height: 200, padding: 10, range: { min: -0.5, max: 1.5 } });
    expect(view.toScreen({ x: 0, y: 1.5 })).toEqual({ x: 10, y: 10 });
    expect(view.toScreen({ x: 1, y: -0.5 })).toEqual({ x: 290, y: 190 });
    const back = view.toCurve(view.toScreen({ x: 0.3, y: 1.2 }));
    expect(back.x).toBeCloseTo(0.3, 12);
    expect(back.y).toBeCloseTo(1.2, 12);
    expect(svgPath(DEFAULT_CURVE, view)).toMatch(/^M 10 .* C .* 290 /);
  });
});

describe("validation", () => {
  it("parses valid input exactly", () => {
    expect(parseCoordinate("x1", " .25 ")).toEqual({ ok: true, value: 0.25 });
    expect(parseCoordinate("y2", "-1.2345678")).toEqual({ ok: true, value: -1.2345678 });
  });

  it.each(["", "-", "abc", "1e3", "0,5", "Infinity", "0x1"])("rejects %j", (text) => {
    expect(parseCoordinate("y1", text).ok).toBe(false);
  });

  it("enforces limits", () => {
    expect(parseCoordinate("x1", "1.01").ok).toBe(false);
    expect(parseCoordinate("x2", "-0.1").ok).toBe(false);
    expect(parseCoordinate("y1", "11").ok).toBe(false);
    expect(curveErrors(DEFAULT_CURVE)).toEqual([]);
    expect(curveErrors(curve(2, NaN, 0, 0))).toHaveLength(2);
  });

  it("clamps and rounds dragged handles", () => {
    expect(clampHandle({ x: -0.2, y: 12 })).toEqual({ x: 0, y: 10 });
    expect(clampHandle({ x: 0.123456, y: -0.0001 })).toEqual({ x: 0.123, y: 0 });
  });

  it("nudges without floating point noise", () => {
    expect(nudge(curve(0.1, 0, 0.5, 1), "x1", 0.2).x1).toBe(0.3);
    expect(nudge(curve(0.995, 0, 0.5, 1), "x1", 0.01).x1).toBe(1);
  });

  it("reports After Effects limits", () => {
    const ids = (c) => compatibilityNotes(c).map((n) => n.id);
    expect(ids(DEFAULT_CURVE)).toEqual([]);
    expect(ids(curve(0, 0, 1, 1))).toEqual(["influence"]);
    expect(ids(curve(0.34, 1.56, 0.64, 1))).toEqual(["spatial"]);
    expect(ids(curve(0.3, -0.2, 0.7, 1))).toEqual(["spatial"]);
  });
});
