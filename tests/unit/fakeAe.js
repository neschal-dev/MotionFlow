/** A small stand-in for After Effects. It tests our code's logic, not Adobe's behaviour. */
import { readFileSync } from "node:fs";
import vm from "node:vm";

const hostDir = new URL("../../host/", import.meta.url);
export const readHost = (name) => readFileSync(new URL(name, hostDir), "utf8");

export const PropertyValueType = { NO_VALUE: 1, ThreeD_SPATIAL: 2, ThreeD: 3, TwoD_SPATIAL: 4, TwoD: 5, OneD: 6, COLOR: 7, SHAPE: 8 };
export const KeyframeInterpolationType = { LINEAR: 11, BEZIER: 12, HOLD: 13 };
export const PropertyType = { PROPERTY: 21, NAMED_GROUP: 22 };

/** A selected property. keys: [{ time, value, ... }]; selected: key indices. */
export function fakeProperty({ name = "Rotation", type = "OneD", keys = [], selected = [], ...extra } = {}) {
  const layer = { name: "Layer 1", id: 7, index: 1, stretch: 100, propertyDepth: 0 };
  const group = { name: "Transform", matchName: "ADBE Transform Group", propertyIndex: 2, propertyDepth: 1, parentProperty: layer };
  const spatial = type.endsWith("_SPATIAL");
  const key = (i) => keys[i - 1];
  const onlySpatial = (value) => {
    if (!spatial) throw new Error("not a spatial property");
    return value;
  };
  return {
    name, matchName: `ADBE ${name}`, propertyIndex: 3, propertyDepth: 2, parentProperty: group,
    propertyType: PropertyType.PROPERTY, propertyValueType: PropertyValueType[type],
    expressionEnabled: false, isSeparationLeader: false, dimensionsSeparated: false,
    numKeys: keys.length, selectedKeys: selected,
    isInterpolationTypeValid: () => true,
    keyTime: (i) => key(i).time,
    keyValue: (i) => key(i).value,
    keyInInterpolationType: (i) => key(i).inType ?? KeyframeInterpolationType.BEZIER,
    keyOutInterpolationType: (i) => key(i).outType ?? KeyframeInterpolationType.BEZIER,
    keyInTemporalEase: (i) => key(i).inEase ?? [{ speed: 0, influence: 33 }],
    keyOutTemporalEase: (i) => key(i).outEase ?? [{ speed: 0, influence: 33 }],
    keyTemporalContinuous: () => false,
    keyTemporalAutoBezier: () => false,
    keyRoving: (i) => onlySpatial(key(i).roving ?? false),
    keyInSpatialTangent: () => onlySpatial([0, 0, 0]),
    keyOutSpatialTangent: () => onlySpatial([0, 0, 0]),
    keySpatialContinuous: () => onlySpatial(false),
    keySpatialAutoBezier: () => onlySpatial(false),
    ...extra,
  };
}

/** Loads the host scripts. activeItem receives the CompItem class. */
export function loadHost(activeItem) {
  return createHost(activeItem).MotionFlow;
}

/** Like loadHost, but returns the whole script realm. */
export function createHost(activeItem) {
  class CompItem {}
  class File {
    constructor(path) {
      this.fsName = path;
      this.exists = true;
      this.parent = { fsName: "host" };
    }
  }
  const context = vm.createContext({ CompItem, File, PropertyValueType, KeyframeInterpolationType, PropertyType });
  const undo = { open: 0, groups: [] };
  context.app = {
    version: "25.0x1",
    project: { activeItem: activeItem?.(CompItem) ?? null },
    beginUndoGroup: (name) => { undo.open++; undo.groups.push(name); },
    endUndoGroup: () => { undo.open--; },
  };
  context.undo = undo;
  context.$ = {
    global: context,
    fileName: "host/main.jsx",
    evalFile: (file) => vm.runInContext(readHost(file.fsName.split("/").pop()), context),
  };
  vm.runInContext(readHost("main.jsx"), context);

  // Arrays returned by the fake must belong to the script's realm, as they do in After Effects.
  const toRealm = vm.runInContext("(function (v) { return JSON.parse(JSON.stringify(v)); })", context);
  for (const property of context.app.project.activeItem?.selectedProperties ?? []) {
    for (const name of ["keyValue", "keyInSpatialTangent", "keyOutSpatialTangent"]) {
      const original = property[name];
      if (original) property[name] = (...args) => {
        const result = original(...args);
        return Array.isArray(result) ? toRealm(result) : result;
      };
    }
  }
  return context;
}
