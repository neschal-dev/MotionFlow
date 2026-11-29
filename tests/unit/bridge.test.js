import { describe, expect, it } from "vitest";
import { createBridge, createCepBridge, toScriptLiteral } from "../../client/services/afterEffectsBridge.js";

function fake(...replies) {
  const scripts = [];
  const evalScript = (script, callback) => {
    scripts.push(script);
    callback(replies.shift());
  };
  return { scripts, bridge: createBridge({ evalScript, extensionPath: 'C:/A "b"/ext' }) };
}

describe("afterEffectsBridge", () => {
  it("loads the host once and returns data", async () => {
    const { bridge, scripts } = fake("OK", '{"ok":true,"data":1}', '{"ok":true,"data":2}');
    expect(await bridge.call("a")).toBe(1);
    expect(await bridge.call("b", { n: 3 })).toBe(2);
    expect(scripts).toHaveLength(3);
    expect(scripts[0]).toContain('C:/A \\"b\\"/ext/host/main.jsx');
    expect(scripts[2]).toBe('$.global.MotionFlow.dispatch("b",{"n":3})');
  });

  it("reports host errors with their code", async () => {
    const { bridge } = fake("OK", '{"ok":false,"error":{"code":"X","message":"nope"}}');
    await expect(bridge.call("a")).rejects.toMatchObject({ code: "X", message: "nope" });
  });

  it("retries loading after a failure", async () => {
    const { bridge } = fake("Error: bad", "OK", '{"ok":true,"data":true}');
    await expect(bridge.call("a")).rejects.toMatchObject({ code: "HOST_LOAD_FAILED" });
    await expect(bridge.call("a")).resolves.toBe(true);
  });

  it("handles evaluation errors and unreadable replies", async () => {
    await expect(fake("OK", "EvalScript error.").bridge.call("a")).rejects.toMatchObject({ code: "HOST_EVAL_ERROR" });
    await expect(fake("OK", "undefined").bridge.call("a")).rejects.toMatchObject({ code: "BAD_RESPONSE" });
  });

  it("times out", async () => {
    const bridge = createBridge({ evalScript: () => {}, extensionPath: "x", timeoutMs: 10 });
    await expect(bridge.call("a")).rejects.toMatchObject({ code: "TIMEOUT" });
  });

  it("never fakes data outside After Effects", async () => {
    await expect(createCepBridge({}).call("a")).rejects.toMatchObject({ code: "NOT_IN_AFTER_EFFECTS" });
  });

  it("escapes line separators", () => {
    expect(toScriptLiteral("\u2028\u2029")).toBe('"\\u2028\\u2029"');
  });
});
