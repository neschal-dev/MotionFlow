import { readFileSync, readdirSync } from "node:fs";
import vm from "node:vm";
import { parse } from "acorn";
import { describe, expect, it } from "vitest";

const hostDir = new URL("../../host/", import.meta.url);
const read = (name) => readFileSync(new URL(name, hostDir), "utf8");

function loadHost(activeItem) {
  class CompItem {}
  class File {
    constructor(path) {
      this.fsName = path;
      this.exists = true;
      this.parent = { fsName: "host" };
    }
  }
  const context = vm.createContext({ CompItem, File });
  context.app = { version: "25.0x1", project: { activeItem: activeItem?.(CompItem) ?? null } };
  context.$ = {
    global: context,
    fileName: "host/main.jsx",
    evalFile: (file) => vm.runInContext(read(file.fsName.split("/").pop()), context),
  };
  vm.runInContext(read("main.jsx"), context);
  return context.MotionFlow;
}

describe("host scripts", () => {
  it.each(readdirSync(hostDir))("%s parses as ES3", (name) => {
    expect(() => parse(read(name), { ecmaVersion: 3 })).not.toThrow();
  });

  it("returns null composition when none is active", () => {
    const reply = JSON.parse(loadHost().dispatch("getHostInfo", {}));
    expect(reply).toEqual({ ok: true, data: { appVersion: "25.0x1", composition: null } });
  });

  it("describes the active composition and escapes its name", () => {
    const name = 'Comp "1" \\ \n \u2028 é';
    const host = loadHost((CompItem) =>
      Object.assign(new CompItem(), { name, width: 1920, height: 1080, frameRate: 29.97, selectedLayers: [{}] }));
    const reply = JSON.parse(host.dispatch("getHostInfo", {}));
    expect(reply.data.composition).toEqual({ name, width: 1920, height: 1080, frameRate: 29.97, selectedLayerCount: 1 });
  });

  it("rejects unknown commands", () => {
    expect(JSON.parse(loadHost().dispatch("toString", {})).error.code).toBe("UNKNOWN_COMMAND");
  });
});
