import { useState } from "react";
import { addressOf, curveBlocker } from "../core/applyPlan.js";
import { compareWithSamples, sampleTimes } from "../core/inspect.js";
import { isSpatial, propertyLabel } from "../core/keyframes.js";
import { DEFAULT_CURVE, compatibilityNotes, round } from "../core/validation.js";
import ApplyBar from "./components/ApplyBar.jsx";
import CurveControls from "./components/CurveControls.jsx";
import CurveEditor from "./components/CurveEditor.jsx";
import HostStatus from "./components/HostStatus.jsx";
import KeyframePanel from "./components/KeyframePanel.jsx";
import useApply from "./hooks/useApply.js";
import useHostInfo from "./hooks/useHostInfo.js";
import useSelection from "./hooks/useSelection.js";

const TABS = [["curve", "Curve"], ["keyframes", "Keyframes"]];

export default function App({ bridge }) {
  const [tab, setTab] = useState("curve");
  const [curve, setCurve] = useState(DEFAULT_CURVE);
  // Message about a curve loaded from keyframes; shown while that curve is unedited.
  const [loaded, setLoaded] = useState(null);
  const [host, refresh] = useHostInfo(bridge);
  const selection = useSelection(bridge);
  const apply = useApply(bridge, curve, selection.clear);
  const notes = compatibilityNotes(curve);

  /** Loads the curve of an existing segment, after comparing it with After Effects. */
  async function openSegment(compositionId, property, segment, option) {
    const { values } = await bridge.call("sampleValues", {
      compositionId,
      address: addressOf(property),
      spatial: isSpatial(property.valueType),
      totalKeys: property.totalKeys,
      keys: [segment.from, segment.to].map((key) => ({ index: key.index, expected: key })),
      times: sampleTimes(segment),
    });
    const { matches, error } = compareWithSamples(property, segment, option, values);
    const where = `${propertyLabel(property)}, keys ${segment.from.index} → ${segment.to.index}`;
    apply.cancel();
    setLoaded({
      curve: option.curve,
      tone: matches ? "ok" : "warn",
      text: matches
        ? `Loaded ${where}. Matches After Effects.`
        : `Loaded ${where}. Approximate: After Effects differs by up to ${round(error * 100, 2)}% of the change.`,
    });
    setCurve(option.curve);
    setTab("curve");
  }

  return (
    <div className="app">
      <header className="app-header">
        <h1>MotionFlow</h1>
        <nav className="tabs" role="tablist">
          {TABS.map(([id, title]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
              {title}
            </button>
          ))}
        </nav>
        <span className="version">v{__APP_VERSION__}</span>
      </header>
      <main className="workspace">
        {tab === "curve" ? (
          <>
            <CurveEditor curve={curve} onChange={setCurve} />
            <CurveControls curve={curve} onChange={setCurve} />
            {notes.length > 0 && (
              <ul className="notes">
                {notes.map((note) => <li key={note.id}>{note.message}</li>)}
              </ul>
            )}
          </>
        ) : (
          <KeyframePanel selection={selection} onOpen={openSegment} />
        )}
      </main>
      {tab === "curve" && (
        <ApplyBar apply={apply} blocker={curveBlocker(curve)} notice={loaded?.curve === curve ? loaded : null} />
      )}
      <HostStatus state={host} onRefresh={refresh} />
    </div>
  );
}
