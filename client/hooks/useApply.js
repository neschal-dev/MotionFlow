import { useRef, useState } from "react";
import { buildPlan } from "../../core/applyPlan.js";
import { count } from "../../core/text.js";
import { SLOW_COMMAND } from "../services/afterEffectsBridge.js";

const IDLE = { busy: false, curve: null, plan: null, message: null, skipped: [] };

/**
 * The Apply action: read the selection, plan, ask first if something needs attention, then write.
 * A review or message belongs to one curve and disappears when the curve changes.
 * Errors stay until the next action.
 */
export default function useApply(bridge, curve, onApplied) {
  const [state, setState] = useState(IDLE);
  const running = useRef(false);
  const latestCurve = useRef(curve);
  latestCurve.current = curve;

  async function run(work) {
    if (running.current) return;
    running.current = true;
    setState({ ...IDLE, busy: true, curve });
    try {
      let outcome = await work();
      if (outcome.plan && latestCurve.current !== curve) {
        outcome = { message: { tone: "warn", text: "The curve changed. Nothing was applied: press Apply again." } };
      }
      // Shown with the curve now in the editor, even if it was edited while working.
      setState({ ...IDLE, curve: latestCurve.current, ...outcome });
    } catch (error) {
      setState({ ...IDLE, curve: latestCurve.current, message: { tone: "error", text: error.message } });
    } finally {
      running.current = false;
    }
  }

  async function write({ compositionId, properties, segmentCount }) {
    try {
      await bridge.call("applyPlan", { compositionId, properties }, SLOW_COMMAND);
    } catch (error) {
      if (error.code !== "TIMEOUT") throw error;
      throw new Error("After Effects has not answered yet. The change may still finish: check the timeline.");
    }
    onApplied();
    const text = `Applied to ${count(segmentCount, "segment")} in ${count(properties.length, "property", "properties")}.`;
    return { message: { tone: "ok", text } };
  }

  const apply = () => run(async () => {
    const plan = buildPlan(await bridge.call("readSelection", {}, SLOW_COMMAND), curve);
    if (plan.segmentCount === 0) {
      const text = plan.skipped.length > 0
        ? "Nothing was changed. No selected segment can be eased."
        : "Select two or more neighbouring keyframes first.";
      return { message: { tone: "warn", text }, skipped: plan.skipped };
    }
    if (plan.skipped.length > 0 || plan.holdCount > 0 || plan.limited.length > 0) return { plan };
    return write(plan);
  });

  const visible = state.busy || state.curve === curve;
  return {
    busy: state.busy,
    plan: visible ? state.plan : null,
    message: visible || state.message?.tone === "error" ? state.message : null,
    skipped: visible ? state.skipped : [],
    apply,
    confirm: () => run(() => write(state.plan)),
    cancel: () => {
      if (!running.current) setState(IDLE);
    },
  };
}
