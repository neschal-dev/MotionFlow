import { easeLabels } from "../../core/keyframes.js";
import { count } from "../../core/text.js";
import { round } from "../../core/validation.js";
import SegmentCurve from "./SegmentCurve.jsx";

const TYPES = { linear: "Linear", bezier: "Bezier", hold: "Hold" };

/** One side of a segment: interpolation type and, for Bezier, speed and influence. */
function Side({ title, type, ease, valueType }) {
  const labels = easeLabels(valueType, ease.length);
  return (
    <div className="side">
      <span className="side-title">{title}: {TYPES[type]}</span>
      {type === "bezier" && ease.map((entry, i) => (
        <span className="ease" key={labels[i]}>
          {labels[i]}: speed {round(entry.speed, 3)}/s, influence {round(entry.influence, 2)}%
        </span>
      ))}
    </div>
  );
}

function Segment({ segment, property, valueType, onOpen }) {
  const { from, to, frames, reason } = segment;
  return (
    <li className={`segment${reason ? " segment-skipped" : ""}`}>
      <div className="segment-title">
        Keys {from.index} → {to.index}
        <span>
          {round(from.time, 3)} s → {round(to.time, 3)} s · {count(round(frames, 2), "frame")}
        </span>
      </div>
      {reason && <p className="skip-reason">{reason}</p>}
      <Side title="Out" type={from.outType} ease={from.outEase} valueType={valueType} />
      <Side title="In" type={to.inType} ease={to.inEase} valueType={valueType} />
      <SegmentCurve property={property} segment={segment} onOpen={onOpen} />
    </li>
  );
}

function Results({ result, onOpen }) {
  if (result.properties.length === 0) {
    return (
      <p className="hint">
        No keyframes selected. Select two or more keyframes in the timeline, then press Read selection.
        {result.selectedWithoutKeys > 0 && " Selected properties have no selected keyframes."}
      </p>
    );
  }
  const skipped = result.skippedSegments + result.skippedProperties;
  return (
    <>
      <p className="summary-line">
        {result.compositionName}: {count(result.readySegments, "segment")} can be eased
        {skipped > 0 && `, ${skipped} skipped`}
      </p>
      <ul className="properties">
        {result.properties.map((property, i) => (
          <li key={`${i}-${property.label}`}>
            <h3 title={property.label}>{property.label}</h3>
            {property.reason && <p className="skip-reason">{property.reason}</p>}
            {property.gaps.map((gap) => <p className="hint" key={gap}>{gap}</p>)}
            <ul>
              {property.segments.map((segment) => (
                <Segment key={segment.from.index} segment={segment} property={property.source}
                  valueType={property.valueType} onOpen={(...args) => onOpen(result.compositionId, ...args)} />
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </>
  );
}

export default function KeyframePanel({ selection, onOpen }) {
  const { loading, result, error, read } = selection;
  return (
    <div className="keyframes">
      <div className="keyframes-toolbar">
        <span className="hint">Shows the selection at the moment you read it.</span>
        <button type="button" onClick={read} disabled={loading}>
          {loading ? "Reading…" : "Read selection"}
        </button>
      </div>
      {error && <p className="input-error" role="alert">{error.message}</p>}
      {result && <Results result={result} onOpen={onOpen} />}
    </div>
  );
}
