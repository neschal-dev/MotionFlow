export default function HostStatus({ info, error, loading }) {
  if (error) {
    return (
      <section className="host" role="alert">
        <p className="error-message">{error.message}</p>
        <p className="muted">Code: {error.code ?? "UNKNOWN"}</p>
      </section>
    );
  }
  if (loading || !info) {
    return <section className="host"><p className="muted">Contacting After Effects…</p></section>;
  }

  const comp = info.composition;
  const rows = [["After Effects", info.appVersion]];
  if (comp) {
    rows.push(
      ["Composition", comp.name],
      ["Size", `${comp.width} × ${comp.height}`],
      ["Frame rate", `${Number(comp.frameRate.toFixed(3))} fps`],
      ["Selected layers", comp.selectedLayerCount],
    );
  }

  return (
    <section className="host">
      <dl>
        {rows.map(([label, value]) => (
          <div className="row" key={label}>
            <dt>{label}</dt>
            <dd title={String(value)}>{value}</dd>
          </div>
        ))}
      </dl>
      {!comp && <p className="muted">No active composition. Open one, then press Refresh.</p>}
    </section>
  );
}
