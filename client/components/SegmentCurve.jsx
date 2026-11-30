import { useState } from "react";
import { inspectSegment } from "../../core/inspect.js";

/** Opens the existing easing of one segment in the editor, or says why it cannot. */
export default function SegmentCurve({ property, segment, onOpen }) {
  const [inspection, setInspection] = useState(null);
  const [error, setError] = useState(null);

  async function open(option) {
    setError(null);
    try {
      await onOpen(property, segment, option);
    } catch (problem) {
      setError(problem.message);
    }
  }

  // Worked out on demand: a selection can hold thousands of segments.
  function inspect() {
    const result = inspectSegment(property, segment);
    setInspection(result);
    if (result.options.length === 1 && result.notes.length === 0) open(result.options[0]);
  }

  const choose = inspection && (inspection.options.length > 1 || inspection.notes.length > 0);

  return (
    <div className="segment-curve">
      {!choose && !inspection?.reason && <button type="button" onClick={inspect}>Edit curve</button>}
      {inspection?.reason && <p className="skip-reason">{inspection.reason}</p>}
      {inspection?.notes.map((note) => <p className="hint" key={note}>{note}</p>)}
      {choose && inspection.options.map((option) => (
        <button type="button" key={option.label} onClick={() => open(option)}>
          Edit {option.label} curve
        </button>
      ))}
      {error && <p className="input-error" role="alert">{error}</p>}
    </div>
  );
}
