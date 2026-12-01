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
| `isMonotonic(curve)` | True if progress never goes backwards (needed for motion paths) |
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

### core/arcLength.js

| Function | Does |
|---|---|
| `controlPoints(fromKey, toKey)` | The four points of a motion path segment |
| `createPath(points)` | `{ length, pointAtDistance(distance) }` |

    createPath([[0, 0], [0, 0], [30, 40], [30, 40]]).length;  // 50

### core/easeConversion.js

| Function | Does |
|---|---|
| `valueChanges(from, to, spatial)` | Change for each ease entry (path length if spatial) |
| `curveToEase(curve, duration, change)` | `{ out, in }`, each `{ speed, influence }` |
| `easeToCurve(outEase, inEase, duration, change)` | The reverse; `change` must not be 0 |
| `linearEase(from, to, spatial)` | Bezier ease that draws the same as Linear sides |
| `sampleSegment(from, to, curve, spatial, fractions)` | Expected values and tolerances inside a segment |

    curveToEase(DEFAULT_CURVE, 2, 360);
    // out: { speed: 0, influence: 33 }, in: { speed: 0, influence: 33 }

### core/applyPlan.js

| Function | Does |
|---|---|
| `curveBlocker(curve)` | Why a curve cannot be applied at all, or null |
| `buildPlan(snapshot, curve)` | What to write, and what is skipped or limited |
| `addressOf(property)` | How the host finds a property again |

    const plan = buildPlan(await bridge.call("readSelection"), DEFAULT_CURVE);
    plan.segmentCount;   // segments that will be written
    plan.skipped;        // [{ label, reason }]

Shape of a plan:

    {
      compositionId, segmentCount, holdCount, skipped, limited,
      properties: [{ label, address, spatial, totalKeys,
        keys: [{ index, expected, inEase, outEase }],  // null side = keep
        checks: [{ time, value, tolerance }],
        keep: [{ time, tolerance }] }]                // motion that must not change
    }

### core/inspect.js and core/text.js

| Function | Does |
|---|---|
| `inspectSegment(property, segment)` | `{ options, notes, reason }`: curves of an existing segment |
| `sampleTimes(segment)` | Times to ask After Effects about |
| `compareWithSamples(property, segment, option, values)` | `{ error, matches }` |
| `count(n, word, plural)` | `count(2, "segment")` gives `"2 segments"` |

### client/

| Part | Does |
|---|---|
| `main.jsx` | Creates the bridge and starts React |
| `App.jsx` | Holds the tab and curve; `openSegment` loads an existing curve |
| `hooks/useHostInfo.js` | Composition info for the bottom bar |
| `hooks/useSelection.js` | Keyframe reading for the Keyframes tab |
| `hooks/useApply.js` | Read, plan, review and write |
| `ApplyBar.jsx` | Apply button, review and result |
| `SegmentCurve.jsx` | **Edit curve** on a segment |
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
| `MF.commands.applyPlan({ compositionId, properties })` | Checks, writes, verifies; restores on failure |
| `MF.commands.sampleValues(request)` | Values of a property at given times |
| `MF.same(actual, expected, tolerance)` | Deep comparison with numeric tolerance |
| `MF.readKey(prop, index, spatial)` | Everything about one keyframe |
| `MF.valueTypeName(type)` | `PropertyValueType` as text |
| `MF.isReadableType(name)`, `MF.isSpatialType(name)` | Which types are read, and which have motion paths |

Shape of `readSelection` data:

    {
      composition: { id, name, frameDuration },
      properties: [{
        name, layer: { id, index, name, stretch }, path: [{ matchName, name, index }],
        valueType, hasExpression, dimensionsSeparated, totalKeys, selectedKeys,
        bezierAllowed, min, max,   // min and max only when the property has them
        neighbours: [],            // unselected keys next to selected ones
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
`tests/unit/fakeAnimation.js` adds writable keyframes and `valueAtTime`. It follows our model of
After Effects, so passing tests do not prove real behaviour.
`tests/ae/apply-steps-test.jsx` builds its plan in ExtendScript, so it needs no Node.js; a unit
test checks that it equals the plan from `core/`. It sets `MF.trace` to log the progress of
`applyPlan` (by default `MF.trace` does nothing).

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

A command that changes the project must check first, wrap its work in one undo group, verify the
result and restore on failure, as `host/apply.jsx` does.

## Release a version

Change the version in `package.json` (use `npm version X.Y.Z --no-git-tag-version`) and twice in
`CSXS/manifest.xml`. A test fails if they differ. Update `CHANGELOG.md` and `docs/PROGRESS.md`.

## Git

Work on a branch, check it, then merge into `main`. To try a branch:

    git fetch
    git switch milestone-4
    npm install
    npm test
    npm run build

## Debugging

With the panel open, visit `http://localhost:8088` in Chrome.
