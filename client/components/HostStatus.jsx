/** One-line connection and composition summary at the bottom of the panel. */
export default function HostStatus({ state, onRefresh }) {
  const { status, info, error } = state;
  const comp = info?.composition;

  let summary = "Contacting After Effects…";
  if (error) summary = error.message;
  else if (comp) {
    const layers = comp.selectedLayerCount;
    summary = `${comp.name} · ${comp.width}×${comp.height} · ` +
      `${Number(comp.frameRate.toFixed(3))} fps · ${layers} ${layers === 1 ? "layer" : "layers"} selected`;
  } else if (info) summary = "No active composition";

  const details = error ? `${error.message} (${error.code ?? "UNKNOWN"})`
    : info ? `After Effects ${info.appVersion}\n${summary}` : summary;

  return (
    <footer className="host-bar">
      <span className={`dot dot-${status}`} aria-hidden="true" />
      <span className={`summary${error ? " summary-error" : ""}`} title={details} role="status">
        {summary}
      </span>
      <button type="button" onClick={onRefresh}>Refresh</button>
    </footer>
  );
}
