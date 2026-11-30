import { useCallback, useState } from "react";
import { analyzeSelection } from "../../core/keyframes.js";
import { SLOW_COMMAND } from "../services/afterEffectsBridge.js";

const EMPTY = { loading: false, result: null, error: null };

/** Keyframe selection, read only when asked because large selections take time. */
export default function useSelection(bridge) {
  const [state, setState] = useState(EMPTY);

  const read = useCallback(async () => {
    setState({ ...EMPTY, loading: true });
    try {
      const snapshot = await bridge.call("readSelection", {}, SLOW_COMMAND);
      setState({ ...EMPTY, result: analyzeSelection(snapshot) });
    } catch (error) {
      setState({ ...EMPTY, error });
    }
  }, [bridge]);

  const clear = useCallback(() => setState(EMPTY), []);

  return { ...state, read, clear };
}
