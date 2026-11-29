import { useEffect, useRef, useState } from "react";
import { createViewport, graphRange, svgPath } from "../../core/curveMath.js";
import { clampHandle, nudge, round } from "../../core/validation.js";

const PADDING = 22;
const HANDLES = [
  { id: 1, xKey: "x1", yKey: "y1", anchor: { x: 0, y: 0 } },
  { id: 2, xKey: "x2", yKey: "y2", anchor: { x: 1, y: 1 } },
];
const ARROWS = { ArrowLeft: ["x", -1], ArrowRight: ["x", 1], ArrowDown: ["y", -1], ArrowUp: ["y", 1] };

/** Tracks an element's size so the SVG is drawn in real pixels. */
function useElementSize() {
  const ref = useRef(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ width, height });
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, size];
}

export default function CurveEditor({ curve, onChange }) {
  const [ref, size] = useElementSize();
  // Set while dragging. The range is frozen so the graph never rescales under the pointer.
  const [drag, setDrag] = useState(null);

  const range = drag ? drag.range : graphRange(curve);
  const view = createViewport({ ...size, padding: PADDING, range });

  const pointerPosition = (event) => {
    const box = ref.current.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };

  function startDrag(event, handle) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.focus();
    const pointer = pointerPosition(event);
    const centre = view.toScreen({ x: curve[handle.xKey], y: curve[handle.yKey] });
    // Remember where the handle was grabbed so it does not jump.
    setDrag({ id: handle.id, range, offset: { x: centre.x - pointer.x, y: centre.y - pointer.y } });
  }

  function moveDrag(event, handle) {
    if (drag?.id !== handle.id) return;
    const pointer = pointerPosition(event);
    // Keep the handle visible. Releasing rescales the graph, allowing further overshoot.
    const screen = {
      x: pointer.x + drag.offset.x,
      y: Math.min(size.height - 6, Math.max(6, pointer.y + drag.offset.y)),
    };
    const point = clampHandle(view.toCurve(screen));
    onChange({ ...curve, [handle.xKey]: point.x, [handle.yKey]: point.y });
  }

  function onKeyDown(event, handle) {
    const arrow = ARROWS[event.key];
    if (!arrow) return;
    event.preventDefault();
    const [axis, direction] = arrow;
    const step = event.shiftKey ? 0.1 : event.altKey ? 0.001 : 0.01;
    onChange(nudge(curve, axis === "x" ? handle.xKey : handle.yKey, direction * step));
  }

  const line = (from, to, className, key) => {
    const a = view.toScreen(from);
    const b = view.toScreen(to);
    return <line key={key} className={className} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />;
  };

  // Horizontal grid every 0.25, wider when the range is large.
  const span = range.max - range.min;
  const yStep = span > 8 ? 1 : span > 3.5 ? 0.5 : 0.25;
  const yLines = [];
  for (let i = Math.ceil(range.min / yStep); i * yStep <= range.max; i++) yLines.push(i * yStep);

  const zero = view.toScreen({ x: 0, y: 0 });
  const one = view.toScreen({ x: 1, y: 1 });

  return (
    <div className="editor" ref={ref}>
      {size.width > 0 && (
        <svg width={size.width} height={size.height} role="group" aria-label="Easing curve editor">
          {[0, 0.25, 0.5, 0.75, 1].map((x) =>
            line({ x, y: range.min }, { x, y: range.max }, "grid", `x${x}`))}
          {yLines.map((y) =>
            line({ x: 0, y }, { x: 1, y }, y === 0 || y === 1 ? "grid grid-strong" : "grid", `y${y}`))}
          <rect className="unit-box" x={zero.x} y={one.y} width={one.x - zero.x} height={zero.y - one.y} />
          {line({ x: 0, y: 0 }, { x: 1, y: 1 }, "linear-guide")}

          <text className="axis" x={zero.x - 6} y={zero.y + 3} textAnchor="end">0</text>
          <text className="axis" x={zero.x - 6} y={one.y + 3} textAnchor="end">1</text>
          <text className="axis" x={size.width - PADDING} y={size.height - 7} textAnchor="end">Time →</text>
          <text className="axis" x={PADDING} y={12}>Progress ↑</text>

          <path className="curve" d={svgPath(curve, view)} />
          <circle className="end-point" cx={zero.x} cy={zero.y} r={3.5} />
          <circle className="end-point" cx={one.x} cy={one.y} r={3.5} />

          {HANDLES.map((handle) => {
            const point = { x: curve[handle.xKey], y: curve[handle.yKey] };
            const screen = view.toScreen(point);
            const label = `Handle ${handle.id}: x ${round(point.x, 3)}, y ${round(point.y, 3)}`;
            return (
              <g key={handle.id}>
                {line(handle.anchor, point, "handle-line")}
                <g
                  className={`handle${drag?.id === handle.id ? " dragging" : ""}`}
                  data-handle={handle.id}
                  transform={`translate(${screen.x} ${screen.y})`}
                  tabIndex={0}
                  role="button"
                  aria-label={`${label}. Use arrow keys to move.`}
                  onPointerDown={(event) => startDrag(event, handle)}
                  onPointerMove={(event) => moveDrag(event, handle)}
                  onLostPointerCapture={() => setDrag(null)}
                  onKeyDown={(event) => onKeyDown(event, handle)}
                >
                  <title>{label}</title>
                  <circle className="hit-area" r={13} />
                  <circle className="knob" r={6} />
                </g>
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}
