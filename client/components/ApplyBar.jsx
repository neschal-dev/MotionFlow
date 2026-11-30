import { count } from "../../core/text.js";

function Skipped({ items }) {
  if (items.length === 0) return null;
  return (
    <ul className="skipped">
      {items.map((item, i) => (
        <li key={i}><b>{item.label}</b>: {item.reason}</li>
      ))}
    </ul>
  );
}

/** Apply button with its result, or the review shown when something needs attention first. */
export default function ApplyBar({ apply, blocker, notice }) {
  const { busy, plan, skipped } = apply;
  const message = apply.message ?? notice;

  if (plan) {
    return (
      <div className="apply-bar">
        {plan.skipped.length > 0 && <p className="apply-message">These will be left unchanged:</p>}
        <Skipped items={plan.skipped} />
        {plan.limited.length > 0 && <p className="apply-message">Check these:</p>}
        <Skipped items={plan.limited} />
        {plan.holdCount > 0 && (
          <p className="apply-message tone-warn">
            {count(plan.holdCount, "Hold segment")} will become Bezier.
          </p>
        )}
        <div className="apply-actions">
          <button type="button" onClick={apply.cancel}>Cancel</button>
          <button type="button" className="primary" onClick={apply.confirm} disabled={Boolean(blocker)}>
            Apply to {count(plan.segmentCount, "segment")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="apply-bar">
      <Skipped items={skipped} />
      <div className="apply-row">
        <p className={`apply-message${message ? ` tone-${message.tone}` : ""}`} role="status">
          {message?.text ?? "Select keyframes in the timeline, then apply."}
        </p>
        <button type="button" className="primary" onClick={apply.apply} disabled={busy || Boolean(blocker)}
          title={blocker ?? "Apply this curve to the selected keyframes"}>
          {busy ? "Working…" : "Apply"}
        </button>
      </div>
    </div>
  );
}
