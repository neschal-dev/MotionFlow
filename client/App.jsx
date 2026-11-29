import { useCallback, useEffect, useRef, useState } from "react";
import HostStatus from "./components/HostStatus.jsx";

export default function App({ bridge }) {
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

  return (
    <main className="app">
      <header className="app-header">
        <h1>MotionFlow</h1>
        <span className={`status status-${state.status}`}>
          {{ loading: "Connecting", connected: "Connected", error: "Not connected" }[state.status]}
        </span>
      </header>
      <HostStatus info={state.info} error={state.error} loading={state.status === "loading"} />
      <footer className="app-footer">
        <span>v0.1.0</span>
        <button type="button" onClick={refresh}>Refresh</button>
      </footer>
    </main>
  );
}
