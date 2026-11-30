import { describe, expect, it } from "vitest";
import { controlPoints, createPath } from "../../core/arcLength.js";
import { curveBlocker } from "../../core/applyPlan.js";
import { progressAtTime } from "../../core/bezier.js";
import { isMonotonic } from "../../core/curveMath.js";
import { curveToEase, easeToCurve, valueChanges } from "../../core/easeConversion.js";

describe("motion path length", () => {
  it("is the distance for a straight line, with even spacing along it", () => {
    const path = createPath([[0, 0], [0, 0], [30, 40], [30, 40]]);
    expect(path.length).toBeCloseTo(50, 9);
    expect(path.pointAtDistance(10)[0]).toBeCloseTo(6, 8);
    expect(path.pointAtDistance(99)).toEqual([30, 40]);
  });

  it("matches a very fine polyline on a curved 3D path", () => {
    const points = controlPoints(
      { value: [100, 500, 0], outTangent: [900, -400, 50] },
      { value: [800, 500, 20], inTangent: [-900, -400, 0] });
    const at = (t) => [0, 1, 2].map((i) => (1 - t) ** 3 * points[0][i] + 3 * (1 - t) ** 2 * t * points[1][i] +
      3 * (1 - t) * t ** 2 * points[2][i] + t ** 3 * points[3][i]);
    let length = 0;
    for (let i = 1; i <= 100000; i++) {
      length += Math.hypot(...at(i / 100000).map((v, d) => v - at((i - 1) / 100000)[d]));
    }
    expect(createPath(points).length / length).toBeCloseTo(1, 6);
  });

  it("is zero when nothing moves", () => {
    expect(createPath([[5, 5], [5, 5], [5, 5], [5, 5]]).length).toBe(0);
  });
});

describe("isMonotonic", () => {
  it("agrees with sampling the curve", () => {
    for (const y1 of [-0.5, 0, 0.4, 1, 1.3, 2]) {
      for (const y2 of [-1, 0, 0.5, 1, 1.4]) {
        let rising = true, previous = 0;
        for (let i = 1; i <= 2000; i++) {
          const t = i / 2000;
          const y = 3 * (1 - t) ** 2 * t * y1 + 3 * (1 - t) * t * t * y2 + t ** 3;
          if (y < previous - 1e-12) rising = false;
          previous = y;
        }
        expect([y1, y2, isMonotonic({ y1, y2 })]).toEqual([y1, y2, rising]);
      }
    }
  });
});

describe("ease conversion", () => {
  const curve = { x1: 0.2, y1: 0.7, x2: 0.4, y2: 1 };

  it("matches the documented example", () => {
    expect(curveToEase({ x1: 0.33, y1: 0, x2: 0.67, y2: 1 }, 2, 360)).toEqual({
      out: { speed: 0, influence: 33 }, in: { speed: 0, influence: expect.closeTo(33, 9) },
    });
  });

  it.each([360, -45, 0.001])("reverses exactly for a change of %s", (change) => {
    const ease = curveToEase(curve, 1.5, change);
    const back = easeToCurve(ease.out, ease.in, 1.5, change);
    for (const key of ["x1", "y1", "x2", "y2"]) expect(back[key]).toBeCloseTo(curve[key], 9);
    expect(progressAtTime(back, 0.3)).toBeCloseTo(progressAtTime(curve, 0.3), 9);
  });

  it("keeps influence inside After Effects' range at the limits", () => {
    const ease = curveToEase({ x1: 0.001, y1: 0, x2: 0.999, y2: 1 }, 1, 1);
    expect(ease.out.influence).toBeGreaterThanOrEqual(0.1);
    expect(ease.in.influence).toBeGreaterThanOrEqual(0.1);
  });

  it("measures change per dimension", () => {
    expect(valueChanges({ value: [1, 2] }, { value: [4, 0] }, false)).toEqual([3, -2]);
  });

  it("blocks curves After Effects cannot hold", () => {
    expect(curveBlocker({ x1: 0, y1: 0, x2: 1, y2: 1 })).toMatch(/0\.001/);
    expect(curveBlocker({ x1: 0.001, y1: 0, x2: 0.999, y2: 1 })).toBeNull();
  });
});
