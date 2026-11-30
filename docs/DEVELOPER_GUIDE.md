# Developer guide

## Commands

| Command | Does |
|---|---|
| `npm test` | Runs the unit tests |
| `npm run build` | Builds the extension into `dist/MotionFlow` |
| `npm run watch` | Rebuilds on every change; reopen the panel to see it |
| `npm run install:dev` | Links the build into After Effects (once) |

Manifest changes need an After Effects restart.

## Folders

| Folder | Contains | Language |
|---|---|---|
| `client/` | Panel interface | React, ES modules |
| `core/` | Math and rules; no React, no browser, no After Effects | ES modules |
| `host/` | Code that runs inside After Effects | ExtendScript (ES3) |
| `scripts/` | Build and install helpers | ES modules |
| `tests/unit/` | Automatic tests | Vitest |
| `tests/ae/` | Scripts and checklists for After Effects | ExtendScript, Markdown |
| `CSXS/`, `.debug` | Extension settings and debug port | XML |
| `vendor/` | Adobe's `CSInterface.js`, unmodified | |

## Rules

- Use ES modules (`import` / `export`). No CommonJS.
- `host/` is ES3: `var`, no arrow functions, no `const`, no built-in `JSON`. A test checks this.
- Math goes in `core/`, with tests. The host only reads and writes.
- Never claim After Effects behaviour that was not tested in After Effects.

## Functions

A curve is `{ x1, y1, x2, y2 }`. `DEFAULT_CURVE` is `{ x1: 0.33, y1: 0, x2: 0.67, y2: 1 }`.

### core/bezier.js

| Function | Does |
|---|---|
| `component(a, b, t)` | One coordinate at `t`, with control values `a`, `b` |
| `componentSlope(a, b, t)` | How fast that coordinate changes with `t` |
| `pointAt(curve, t)` | `{ x, y }` at `t` |
| `solveTForX(curve, x)` | The `t` at which the curve reaches time `x` |
| `progressAtTime(curve, x)` | Animation progress at time `x` |

    progressAtTime(DEFAULT_CURVE, 0.5);   // 0.5
    progressAtTime(DEFAULT_CURVE, 0.25);  // about 0.157 (still slow near the start)

### core/curveMath.js

| Function | Does |
|---|---|
| `progressExtent(curve)` | Exact lowest and highest progress |
| `graphRange(curve)` | Vertical range the graph should show |
| `createViewport(options)` | `toScreen` and `toCurve` converters |
| `svgPath(curve, viewport)` | SVG path text for the curve |

    progressExtent({ x1: 0.34, y1: 1.56, x2: 0.64, y2: 1 });  // { min: 0, max: about 1.098 }

    const view = createViewport({ width: 220, height: 170, padding: 10, range: { min: -0.25, max: 1.25 } });
    view.toScreen({ x: 0.5, y: 0.5 });  // { x: 110, y: 85 }

### core/validation.js

| Function | Does |
|---|---|
| `parseCoordinate(key, text)` | Checks typed text |
| `curveErrors(curve)` | List of problems; empty means valid |
| `clampHandle(point)` | Limits and rounds a dragged handle |
| `nudge(curve, key, delta)` | New curve with one value stepped |
| `compatibilityNotes(curve)` | After Effects limitations of a curve |
| `round(value, decimals)` | Removes floating point noise |

    parseCoordinate("x1", "1.5");          // { ok: false, message: "X1 must be between 0 and 1." }
    clampHandle({ x: 1.2, y: 0.12345 });   // { x: 1, y: 0.123 }
    nudge(DEFAULT_CURVE, "x1", 0.01);      // x1 becomes 0.34

### core/keyframes.js

| Function | Does |
|---|---|
| `analyzeSelection(snapshot)` | Segments, reasons and counts for a whole selection |
| `analyzeProperty(property, frameDuration)` | The same for one property |
| `propertyLabel(property)` | Layer name and path as text |
| `easeLabels(valueType, count)` | Names of the ease entries |
| `isSpatial(valueType)` | True for motion-path properties |

    easeLabels("ThreeD", 3);          // ["X", "Y", "Z"]
    easeLabels("ThreeD_SPATIAL", 1);  // ["Path"]

    const result = analyzeSelection(await bridge.call("readSelection"));
    result.readySegments;                    // number of segments that can be eased
    result.properties[0].segments[0].reason; // null, or why it is skipped

### client/

| Part | Does |
|---|---|
| `main.jsx` | Creates the bridge and starts React |
| `App.jsx` | Holds the tab and curve; `useHostInfo` loads composition info, `useSelection` reads keyframes |
| `CurveEditor.jsx` | SVG graph, dragging, keyboard control; `useElementSize` measures the graph |
| `CurveControls.jsx` | Number fields, readout, Reset |
| `HostStatus.jsx` | Bottom status bar |
| `KeyframePanel.jsx` | Keyframes tab |

The editor and the controls receive the same `curve` and `onChange`, so they always agree.
While dragging, the graph range is frozen so it does not move under the pointer.

### client/services/afterEffectsBridge.js

| Function | Does |
|---|---|
| `createCepBridge(window)` | Real bridge inside After Effects, otherwise one that reports an error |
| `createBridge(options)` | Bridge logic, testable with a fake `evalScript` |
| `bridge.call(command, payload, options)` | Runs a host command, returns its data or throws `BridgeError`. `options.timeoutMs` allows slow commands more time |
| `toScriptLiteral(value)` | Turns a value into safe ExtendScript text |

    const info = await bridge.call("getHostInfo");
    info.composition?.name;

### host/

| Function | Does |
|---|---|
| `MF.dispatch(name, payload)` | Runs a command and always returns JSON text |
| `MF.error(code, message)` | An expected error with a code |
| `MF.toJson(value)` | JSON writer (ExtendScript has none built in here) |
| `MF.commands.getHostInfo()` | App version and active composition |
| `MF.commands.readSelection()` | Snapshot of selected properties and keyframes |
| `MF.readKey(prop, index, spatial)` | Everything about one keyframe |
| `MF.valueTypeName(type)` | `PropertyValueType` as text |
| `MF.isReadableType(name)`, `MF.isSpatialType(name)` | Which types are read, and which have motion paths |

Shape of `readSelection` data:

    {
      composition: { id, name, frameDuration },
      properties: [{
        name, layer: { id, index, name, stretch }, path: [{ matchName, name, index }],
        valueType, hasExpression, dimensionsSeparated, totalKeys, selectedKeys,
        keys: [{ index, time, value, inType, outType, inEase, outEase,
                 temporalContinuous, temporalAutoBezier,
                 // motion-path properties only:
                 roving, inTangent, outTangent, spatialContinuous, spatialAutoBezier }]
      }],
      selectedWithoutKeys
    }

A property that could not be read has `readError` and may lack the other fields.
`keys` is empty for unsupported types and for separated leaders.

`tests/unit/fakeAe.js` imitates the After Effects objects the host uses, for unit tests.

## Add a host command

1. Create `host/example.jsx`:

       (function () {
           var MF = $.global.MotionFlow;
           MF.commands.getProjectName = function () {
               if (!app.project.file) throw MF.error("NOT_SAVED", "Save the project first.");
               return { name: app.project.file.name };
           };
       }());

2. Add `"example.jsx"` to the `modules` list in `host/main.jsx`.
3. In the panel: `const { name } = await bridge.call("getProjectName");`
4. Add a test in `tests/unit/host.test.js`, then try it in After Effects.

A command that changes the project must wrap its work in one undo group.

## Release a version

Change the version in `package.json` (use `npm version X.Y.Z --no-git-tag-version`) and twice in
`CSXS/manifest.xml`. A test fails if they differ. Update `CHANGELOG.md` and `docs/PROGRESS.md`.

## Git

Work on a branch, check it, then merge into `main`. To try a branch:

    git fetch
    git switch milestone-3
    npm install
    npm test
    npm run build

## Debugging

With the panel open, visit `http://localhost:8088` in Chrome.
