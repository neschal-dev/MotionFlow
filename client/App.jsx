import { useCallback, useEffect, useRef, useState } from "react";
import { DEFAULT_CURVE, compatibilityNotes } from "../core/validation.js";
import CurveControls from "./components/CurveControls.jsx";
import CurveEditor from "./components/CurveEditor.jsx";
import HostStatus from "./components/HostStatus.jsx";

/** Connection state of the panel, refreshed on demand and when the panel gains focus. */
function useHostInfo(bridge) {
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

export default function App({ bridge }) {
  const [curve, setCurve] = useState(DEFAULT_CURVE);
  const [host, refresh] = useHostInfo(bridge);
  const notes = compatibilityNotes(curve);

  return (
    <div className="app">
      <header className="app-header">
        <h1>MotionFlow</h1>
        <span className="version">v{__APP_VERSION__}</span>
      </header>
      <main className="workspace">
        <CurveEditor curve={curve} onChange={setCurve} />
        <CurveControls curve={curve} onChange={setCurve} />
        {notes.length > 0 && (
          <ul className="notes">
            {notes.map((note) => <li key={note.id}>{note.message}</li>)}
          </ul>
        )}
      </main>
      <HostStatus state={host} onRefresh={refresh} />
    </div>
  );
}
