# MotionFlow architecture

## Verdict on the proposed structure
The separation (client / host / core) is sound. Five changes:

1. **All easing math lives in `core/`.** ExtendScript cannot import ES modules, so math in `host/` would be a second, untestable copy. The host only reads and writes keyframes.
2. **Read, plan, apply.** Host returns a snapshot; `core/` builds a write plan; the host re-checks the snapshot, then writes inside one undo group.
3. `host/easing.jsx` becomes `host/apply.jsx` (it writes a plan; it computes nothing).
4. `CSInterface.js` is third-party code, so it goes in `vendor/`.
5. The build output `dist/MotionFlow/` is the extension folder. Source and `node_modules` never ship.

## Runtime

    React panel (CEP Chromium)
      client/services/afterEffectsBridge.js
            |  evalScript: MotionFlow.dispatch("command", {...})
            v  JSON: {ok, data} | {ok:false, error:{code, message}}
      host/main.jsx -> command modules (ExtendScript, ES3)

    core/  pure ES modules, used by the panel and by Node tests

## Apply contract (Milestones 3 and 4)
- Snapshot per property: stable address (comp id, layer id, match-name/index path), value type, expression state, separation state, and per relevant key: index, time, value, interpolation types, in/out ease arrays, temporal continuity and auto-Bezier, roving, spatial tangents and flags.
- A curve applies to a **segment**: two consecutive keys that are both selected. It writes only the out side of the first key and the in side of the second.
- The other side of each written key keeps its ease and interpolation type, except a Linear side: it is rewritten as the equivalent Bezier (average speed, influence 100/6) so the key shows the hourglass. The host samples that motion before and after and restores on any difference. Beside a roving key it stays Linear.
- Before writing, the host compares each planned key with the snapshot and requires it to be selected. Any difference aborts.
- All writes happen in one `evalScript` call and one undo group.
- After writing, the host reads back every key of the written properties and samples the motion against values computed in `core/`. Any difference restores the old settings and reports it.
- Unsupported parts and property limits are shown for confirmation before anything is written. Nothing is skipped silently.

## Files and responsibilities
M = milestone that creates the file. Files for M1 to M4 exist now.

| File | Responsibility | M |
|---|---|---|
| `CSXS/manifest.xml` | Extension identity, hosts, panel geometry | 1 |
| `.debug` | Remote debugging port (development only) | 1 |
| `vite.config.js`, `scripts/cep-build.js` | Build a CEP-loadable bundle | 1 |
| `scripts/install-dev.js` | Link the build into the CEP extensions folder | 1 |
| `vendor/CSInterface.js` | Adobe CEP 12 library, unmodified | 1 |
| `client/index.html`, `main.jsx`, `App.jsx` | Entry and top-level state | 1 |
| `client/components/HostStatus.jsx` | Connection and composition status | 1 |
| `client/services/afterEffectsBridge.js` | The only code that talks to CSInterface | 1 |
| `client/styles/global.css` | Theme tokens and layout | 1 |
| `host/main.jsx` | Namespace, module loading, command dispatch | 1 |
| `host/utils.jsx` | JSON output and structured errors | 1 |
| `host/system.jsx` | Application and composition info | 1 |
| `core/bezier.js` | Cubic Bezier evaluation and x-to-t solving | 2 |
| `core/curveMath.js` | Curve bounds, graph coordinate transforms, SVG path | 2 |
| `core/validation.js` | Curve limits, input parsing, compatibility notes (presets in M5) | 2 |
| `client/components/CurveEditor.jsx`, `CurveControls.jsx` | SVG graph, handles, numeric inputs | 2 |
| `client/styles/editor.css`, `components.css` | Editor and control styling | 2 |
| `host/selection.jsx` | Active comp, selected properties and keyframes | 3 |
| `host/keyframes.jsx` | Read keyframe snapshots | 3 |
| `core/keyframes.js` | Segments of a selection and why some cannot be eased | 3 |
| `client/components/KeyframePanel.jsx` | Selection and inspection results | 3 |
| `core/arcLength.js` | Spatial path length | 4 |
| `core/easeConversion.js` | Curve to KeyframeEase and back | 4 |
| `core/applyPlan.js` | Snapshot plus curve gives a write plan | 4 |
| `core/inspect.js`, `core/text.js` | Existing easing to curve; wording helper | 4 |
| `host/apply.jsx` | Check, write, verify, restore; sample values | 4 |
| `client/hooks/` | Host info, selection and apply state | 4 |
| `client/components/ApplyBar.jsx`, `SegmentCurve.jsx` | Apply and Edit curve | 4 |
| `presets/defaults.json`, `schema.json` | Built-ins and versioned schema | 5 |
| `client/services/presetStore.js` | Atomic file storage, import, export, migration | 5 |
| `client/components/PresetLibrary.jsx` | Search, categories, rename, delete | 5 |
| `client/components/Preview.jsx` | Curve comparison, later motion preview | 5 |

## Decisions
- **CEP 11 and later** (After Effects 18.4+, Chromium 88). CEP 12 arrived with After Effects 25.0.
- **ES modules in all JavaScript source.** The bundle is emitted as a classic script (IIFE) to avoid module loading restrictions on `file://` pages. No CommonJS.
- **SVG** for the graph. React state only; no state library until needed.
- **Node integration stays off** until preset files need it; `window.cep.fs` is evaluated first.
- **Presets are files** in the user data folder, not `localStorage`.
