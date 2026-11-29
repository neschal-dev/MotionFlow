import { useState } from "react";
import { DEFAULT_CURVE, KEYS, nudge, parseCoordinate, round } from "../../core/validation.js";

const format = (value) => String(round(value, 6));

/** Typed text is only applied on Enter or when the field loses focus. */
function NumberField({ name, curve, onChange, onError }) {
  const [draft, setDraft] = useState(null);
  const [invalid, setInvalid] = useState(false);

  function reset() {
    setDraft(null);
    setInvalid(false);
    onError(null);
  }

  function commit() {
    if (draft === null) return true;
    const result = parseCoordinate(name, draft);
    if (!result.ok) {
      setInvalid(true);
      onError(result.message);
      return false;
    }
    reset();
    onChange({ ...curve, [name]: result.value });
    return true;
  }

  function onKeyDown(event) {
    if (event.key === "Enter") {
      commit();
    } else if (event.key === "Escape") {
      reset();
    } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      const typed = draft === null ? null : parseCoordinate(name, draft);
      const base = typed?.ok ? { ...curve, [name]: typed.value } : curve;
      const step = event.shiftKey ? 0.1 : event.altKey ? 0.001 : 0.01;
      reset();
      onChange(nudge(base, name, event.key === "ArrowUp" ? step : -step));
    }
  }

  return (
    <label className="field">
      <span>{name.toUpperCase()}</span>
      <input
        type="text"
        inputMode="decimal"
        spellCheck={false}
        value={draft ?? format(curve[name])}
        aria-invalid={invalid}
        onFocus={(event) => event.target.select()}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={onKeyDown}
        onBlur={() => {
          // Leaving the field with invalid text restores the last valid value.
          if (!commit()) reset();
        }}
      />
    </label>
  );
}

export default function CurveControls({ curve, onChange }) {
  const [error, setError] = useState(null);
  const isDefault = KEYS.every((key) => curve[key] === DEFAULT_CURVE[key]);

  return (
    <div className="controls">
      <div className="fields">
        {KEYS.map((key) => (
          <NumberField key={key} name={key} curve={curve} onChange={onChange} onError={setError} />
        ))}
      </div>
      {error && <p className="input-error" role="alert">{error}</p>}
      <div className="readout">
        <code>cubic-bezier({KEYS.map((key) => format(curve[key])).join(", ")})</code>
        <button type="button" disabled={isDefault} onClick={() => { setError(null); onChange(DEFAULT_CURVE); }}>
          Reset
        </button>
      </div>
    </div>
  );
}
