/**
 * A stand-in for After Effects keyframe animation, evaluated inside the same vm realm as the
 * host scripts. It follows the ease model confirmed by tests/ae/probe-temporal-ease.jsx.
 * It cannot prove how After Effects behaves; the After Effects tests in tests/ae do that.
 */
export function install(scope) {
  const LINEAR = 11, BEZIER = 12, HOLD = 13;
  const copy = (value) => (Array.isArray(value) ? value.slice() : value);
  const eases = (list) => list.map((e) => ({ speed: e.speed, influence: e.influence }));
  const cubic = (a, b, c, d, t) => {
    const u = 1 - t;
    return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
  };

  scope.KeyframeEase = function KeyframeEase(speed, influence) {
    if (!(influence >= 0.1 && influence <= 100)) throw new Error("influence out of range");
    this.speed = speed;
    this.influence = influence;
  };

  /** keys: [{ time, value, inType?, outType?, ... }] */
  scope.animatedProperty = function animatedProperty(options) {
    const type = options.type || "OneD";
    const spatial = type.endsWith("_SPATIAL");
    const size = spatial ? 1 : Array.isArray(options.keys[0].value) ? options.keys[0].value.length : 1;
    const flat = () => Array.from({ length: size }, () => ({ speed: 0, influence: 16.666667 }));
    const zero = () => options.keys[0].value.map(() => 0);
    const keys = options.keys.map((k) => Object.assign(
      { inType: LINEAR, outType: LINEAR, inEase: flat(), outEase: flat(), continuous: false, auto: false, roving: false },
      spatial ? { inTangent: zero(), outTangent: zero() } : {}, k));
    const key = (i) => keys[i - 1];
    const onlySpatial = (value) => {
      if (!spatial) throw new Error("not a spatial property");
      return value;
    };

    function pathPoint(a, b, t) {
      return a.value.map((v, d) => cubic(v, v + a.outTangent[d], b.value[d] + b.inTangent[d], b.value[d], t));
    }
    function path(a, b) {
      const steps = 4000, table = [0];
      let last = pathPoint(a, b, 0);
      for (let i = 1; i <= steps; i++) {
        const next = pathPoint(a, b, i / steps);
        table.push(table[i - 1] + Math.hypot(...next.map((v, d) => v - last[d])));
        last = next;
      }
      return {
        length: table[steps],
        at(s) {
          let i = 1;
          while (i < steps && table[i] < s) i++;
          const span = table[i] - table[i - 1];
          return pathPoint(a, b, (i - 1 + (span ? (s - table[i - 1]) / span : 0)) / steps);
        },
      };
    }

    // One dimension: a Bezier in (time, value) built from the two eases.
    function travel(a, b, from, to, d, time) {
      const dt = b.time - a.time, average = (to - from) / dt;
      const side = (sideType, ease) => (sideType === LINEAR ? { speed: average, influence: 100 / 6 } : ease);
      const out = side(a.outType, a.outEase[d]), into = side(b.inType, b.inEase[d]);
      const h1 = (out.influence / 100) * dt, h2 = (into.influence / 100) * dt;
      let low = 0, high = 1;
      for (let i = 0; i < 60; i++) {
        const t = (low + high) / 2;
        if (cubic(a.time, a.time + h1, b.time - h2, b.time, t) < time) low = t;
        else high = t;
      }
      return cubic(from, from + out.speed * h1, to - into.speed * h2, to, (low + high) / 2);
    }

    function valueAtTime(time) {
      let i = 0;
      while (i < keys.length - 2 && keys[i + 1].time <= time) i++;
      const a = keys[i], b = keys[i + 1];
      if (a.outType === HOLD) return copy(a.value);
      if (spatial) {
        const p = path(a, b);
        return p.at(travel(a, b, 0, p.length, 0, time));
      }
      if (!Array.isArray(a.value)) return travel(a, b, a.value, b.value, 0, time);
      return a.value.map((v, d) => travel(a, b, v, b.value[d], d, time));
    }

    return {
      name: options.name || "Rotation", matchName: "ADBE " + (options.name || "Rotation"),
      propertyType: 21, propertyValueType: scope.PropertyValueType[type],
      expressionEnabled: false, isSeparationLeader: false, dimensionsSeparated: false,
      selectedKeys: options.selected || keys.map((_, i) => i + 1),
      keys,
      get numKeys() { return keys.length; },
      keyTime: (i) => key(i).time,
      keyValue: (i) => copy(key(i).value),
      keyInInterpolationType: (i) => key(i).inType,
      keyOutInterpolationType: (i) => key(i).outType,
      keyInTemporalEase: (i) => eases(key(i).inEase),
      keyOutTemporalEase: (i) => eases(key(i).outEase),
      keyTemporalContinuous: (i) => key(i).continuous,
      keyTemporalAutoBezier: (i) => key(i).auto,
      keyRoving: (i) => onlySpatial(key(i).roving),
      keyInSpatialTangent: (i) => onlySpatial(copy(key(i).inTangent)),
      keyOutSpatialTangent: (i) => onlySpatial(copy(key(i).outTangent)),
      keySpatialContinuous: () => onlySpatial(false),
      keySpatialAutoBezier: () => onlySpatial(false),
      setTemporalEaseAtKey(i, inEase, outEase) {
        if (inEase.length !== size || outEase.length !== size) throw new Error("wrong number of eases");
        Object.assign(key(i), { inEase: eases(inEase), outEase: eases(outEase), inType: BEZIER, outType: BEZIER });
      },
      isInterpolationTypeValid: () => true,
      setInterpolationTypeAtKey(i, inType, outType) { Object.assign(key(i), { inType, outType }); },
      setTemporalContinuousAtKey(i, on) { key(i).continuous = on; },
      setTemporalAutoBezierAtKey(i, on) { key(i).auto = on; },
      valueAtTime,
    };
  };

  /** A composition with one layer holding the given properties, all selected. */
  scope.fakeComposition = function fakeComposition(properties) {
    const layer = { name: "Layer 1", id: 7, index: 1, stretch: 100, propertyDepth: 0 };
    const group = { name: "Transform", matchName: "ADBE Transform Group", propertyIndex: 1, propertyDepth: 1, parentProperty: layer };
    const finder = (list) => (which) =>
      (typeof which === "number" ? list[which - 1] : list.find((p) => p.matchName === which)) || null;
    layer.property = finder([group]);
    group.property = finder(properties);
    properties.forEach((p, i) => Object.assign(p, { propertyIndex: i + 1, propertyDepth: 2, parentProperty: group }));
    const comp = Object.assign(new scope.CompItem(), {
      id: 1, name: "Comp 1", frameDuration: 1 / 30, numLayers: 1,
      layer: () => layer, selectedProperties: properties,
    });
    scope.app.project.activeItem = comp;
    return comp;
  };
}
