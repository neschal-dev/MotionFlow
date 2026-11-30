import { useCallback, useEffect, useRef, useState } from "react";

/** Connection state of the panel, refreshed on demand and when the panel gains focus. */
export default function useHostInfo(bridge) {
  const [state, setState] = useState({ status: "loading", info: null, error: null });
  const busy = useRef(false);

  const refresh = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const info = await bridge.call("getHostInfo");
      setState({ status: "connected", info, error: null });
    } catch (error) {
      // Old information is dropped so the panel never shows stale data as current.
      setState({ status: "error", info: null, error });
    } finally {
      busy.current = false;
    }
  }, [bridge]);

  useEffect(() => {
    refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refresh]);

  return [state, refresh];
}
