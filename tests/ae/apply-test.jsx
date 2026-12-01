/*
    MotionFlow Milestone 4 test. Run in After Effects: File > Scripts > Run Script File.
    Builds a temporary composition, applies curves with the extension's own code, then checks
    the motion and every keyframe against After Effects. The composition is removed afterwards.

    Needs: Node.js, and Edit > Preferences > Scripting & Expressions >
    "Allow Scripts to Write Files and Access Network". Keep this file inside the project folder.
*/
(function () {
    var root = new File($.fileName).parent.parent.parent.fsName;
    var report = ["After Effects " + app.version];
    var failures = 0;
    var T = KeyframeInterpolationType;

    var EASE = [0.33, 0, 0.67, 1];
    var SNAPPY = [0.9, 0.05, 0.1, 0.95];
    var ASYMMETRIC = [0.2, 0.7, 0.4, 1];
    var OVERSHOOT = [0.34, 1.56, 0.64, 1];

    function check(name, condition, detail) {
        if (!condition) failures++;
        report.push((condition ? "PASS " : "FAIL ") + name +
            (condition || detail === undefined ? "" : "  (" + detail + ")"));
    }

    function info(text) {
        report.push("INFO " + text);
    }

    // Our own code produced these texts, so eval is safe here.
    function parse(text) {
        return eval("(" + text + ")");
    }

    var MF = null;

    function host(command, payload) {
        return parse(MF.dispatch(command, payload || {}));
    }

    function read() {
        var reply = host("readSelection");
        if (!reply.ok) throw new Error(reply.error.message);
        return reply.data;
    }

    // Runs the panel's planning code with Node.js.
    function node(request) {
        var input = new File(Folder.temp.fsName + "/motionflow-request.json");
        var output = new File(Folder.temp.fsName + "/motionflow-reply.json");
        if (output.exists) output.remove();
        input.encoding = "UTF-8";
        if (!input.open("w")) throw new Error("Cannot write files. Enable the scripting preference.");
        input.write(MF.toJson(request));
        input.close();
        var command = "node \"" + root + "/tests/ae/plan-cli.mjs\" \"" + input.fsName + "\" \"" + output.fsName + "\"";
        if ($.os.indexOf("Windows") >= 0) command = "cmd.exe /c " + command + " 2>&1";
        var said = system.callSystem(command);
        if (!output.exists) throw new Error("Node.js did not answer: " + said);
        output.encoding = "UTF-8";
        output.open("r");
        var reply = parse(output.read());
        output.close();
        if (!reply.ok) throw new Error("Planning failed: " + reply.error);
        return reply.data;
    }

    function curveObject(c) {
        return { x1: c[0], y1: c[1], x2: c[2], y2: c[3] };
    }

    // Reads the selection and plans with the given curve.
    function planFor(curve) {
        return node({ task: "plan", snapshot: read(), curve: curveObject(curve) });
    }

    function send(plan) {
        return host("applyPlan", { compositionId: plan.compositionId, properties: plan.properties });
    }

    /* ---- independent mathematics, so the extension is not checked against itself ---- */

    function bez(a, b, c, d, u) {
        var v = 1 - u;
        return v * v * v * a + 3 * v * v * u * b + 3 * v * u * u * c + u * u * u * d;
    }

    function curveY(c, x) {
        var low = 0, high = 1, u = 0.5, i;
        for (i = 0; i < 60; i++) {
            u = (low + high) / 2;
            if (bez(0, c[0], c[2], 1, u) < x) low = u; else high = u;
        }
        return bez(0, c[1], c[3], 1, u);
    }

    function distance(p, q) {
        var sum = 0, d;
        for (d = 0; d < p.length; d++) sum += (p[d] - q[d]) * (p[d] - q[d]);
        return Math.sqrt(sum);
    }

    function motionPath(a, b) {
        var STEPS = 4000, table = [0], previous, next, i;
        function point(u) {
            var p = [], d;
            for (d = 0; d < a.value.length; d++) {
                p.push(bez(a.value[d], a.value[d] + a.outTangent[d], b.value[d] + b.inTangent[d], b.value[d], u));
            }
            return p;
        }
        previous = point(0);
        for (i = 1; i <= STEPS; i++) {
            next = point(i / STEPS);
            table.push(table[i - 1] + distance(previous, next));
            previous = next;
        }
        return {
            length: table[STEPS],
            at: function (s) {
                var low = 0, high = STEPS, mid;
                while (high - low > 1) {
                    mid = Math.floor((low + high) / 2);
                    if (table[mid] < s) low = mid; else high = mid;
                }
                var span = table[high] - table[low];
                return point((low + (span ? (s - table[low]) / span : 0)) / STEPS);
            }
        };
    }

    // Largest difference from the curve inside one segment, as a share of the change.
    function segmentError(prop, curve, a, b, spatial) {
        var path = spatial ? motionPath(a, b) : null;
        var isList = a.value instanceof Array;
        var scale = 0, worst = 0, i, d, y, time, actual, from, expected, miss;
        if (!spatial) {
            for (d = 0; d < (isList ? a.value.length : 1); d++) {
                scale = Math.max(scale, Math.abs(isList ? b.value[d] - a.value[d] : b.value - a.value));
            }
        }
        for (i = 0; i <= 40; i++) {
            y = curveY(curve, i / 40);
            time = a.time + (b.time - a.time) * i / 40;
            actual = prop.valueAtTime(time, true);
            if (spatial) {
                worst = Math.max(worst, distance(actual, path.at(y * path.length)) / path.length);
            } else {
                for (d = 0; d < (isList ? a.value.length : 1); d++) {
                    from = isList ? a.value[d] : a.value;
                    expected = from + ((isList ? b.value[d] : b.value) - from) * y;
                    miss = Math.abs((isList ? actual[d] : actual) - expected);
                    if (prop.hasMax && expected > prop.maxValue) miss = Math.min(miss, Math.abs(actual - prop.maxValue));
                    if (prop.hasMin && expected < prop.minValue) miss = Math.min(miss, Math.abs(actual - prop.minValue));
                    worst = Math.max(worst, miss / scale);
                }
            }
        }
        return worst;
    }

    /* ---- keyframe snapshots ---- */

    function isSpatialProperty(prop) {
        return MF.isSpatialType(MF.valueTypeName(prop.propertyValueType));
    }

    function dump(prop) {
        var keys = [], i;
        for (i = 1; i <= prop.numKeys; i++) keys.push(MF.readKey(prop, i, isSpatialProperty(prop)));
        return keys;
    }

    function same(a, b) {
        return MF.same(a, b, 0.0001);
    }

    // Lists differences between two dumps, ignoring the sides that were meant to change.
    function damage(before, after, segments) {
        var problems = [], i, s, field, a, b, wroteIn, wroteOut;
        var fixed = ["time", "value", "roving", "inTangent", "outTangent", "spatialContinuous", "spatialAutoBezier"];
        if (before.length !== after.length) return "number of keys changed";
        for (i = 0; i < before.length; i++) {
            a = before[i];
            b = after[i];
            wroteIn = false;
            wroteOut = false;
            for (s = 0; s < segments.length; s++) {
                if (segments[s][0] === a.index) wroteOut = true;
                if (segments[s][1] === a.index) wroteIn = true;
            }
            for (s = 0; s < fixed.length; s++) {
                field = fixed[s];
                if (a[field] !== undefined && !same(b[field], a[field])) problems.push("key " + a.index + " " + field);
            }
            // An eased key's other Linear side becomes Bezier too, except beside a roving key.
            if (wroteIn || wroteOut) {
                if (a.inType === "linear" && !(i > 0 && before[i - 1].roving)) wroteIn = true;
                if (a.outType === "linear" && !(i < before.length - 1 && before[i + 1].roving)) wroteOut = true;
            }
            if (wroteIn) {
                if (b.inType !== "bezier") problems.push("key " + a.index + " in not bezier");
            } else if (b.inType !== a.inType || (a.inType === "bezier" && !same(b.inEase, a.inEase))) {
                problems.push("key " + a.index + " in side changed");
            }
            if (wroteOut) {
                if (b.outType !== "bezier") problems.push("key " + a.index + " out not bezier");
            } else if (b.outType !== a.outType || (a.outType === "bezier" && !same(b.outEase, a.outEase))) {
                problems.push("key " + a.index + " out side changed");
            }
            if (!wroteIn && !wroteOut && (b.temporalContinuous !== a.temporalContinuous ||
                    b.temporalAutoBezier !== a.temporalAutoBezier)) {
                problems.push("key " + a.index + " continuity changed");
            }
        }
        return problems.join(", ");
    }

    var comp = null;

    // Each scenario uses a new layer, so earlier selections cannot interfere.
    function scenario(name, work) {
        var layer = null;
        try {
            layer = comp.layers.addShape();
            layer.name = "Test";
            work(layer);
        } catch (e) {
            check(name, false, e.toString() + " line " + e.line);
        } finally {
            if (layer) layer.remove();
        }
    }

    // Look properties up again every time: After Effects can invalidate references.
    function transform(layer, matchName) {
        return function () {
            return layer.property("ADBE Transform Group").property(matchName);
        };
    }

    function addKeys(get, times, values) {
        var i;
        for (i = 0; i < values.length; i++) get().setValueAtTime(times[i], values[i]);
    }

    function select(get, indices) {
        var i;
        for (i = 1; i <= get().numKeys; i++) get().setSelectedAtKey(i, false);
        for (i = 0; i < indices.length; i++) get().setSelectedAtKey(indices[i], true);
    }

    function straighten(get) {
        var i, flat = [0, 0, 0];
        for (i = 1; i <= get().numKeys; i++) {
            get().setSpatialAutoBezierAtKey(i, false);
            get().setSpatialContinuousAtKey(i, false);
            get().setSpatialTangentsAtKey(i, flat, flat);
        }
    }

    // Values across every segment that is not meant to change.
    function outsideMotion(prop, segments) {
        var result = [], k, s, i, eased, a, b;
        for (k = 1; k < prop.numKeys; k++) {
            eased = false;
            for (s = 0; s < segments.length; s++) {
                if (segments[s][0] === k) eased = true;
            }
            if (eased) continue;
            a = prop.keyTime(k);
            b = prop.keyTime(k + 1);
            for (i = 1; i < 20; i++) {
                result.push({ time: a + (b - a) * i / 20, value: prop.valueAtTime(a + (b - a) * i / 20, true) });
            }
        }
        return result;
    }

    // Largest difference, in the property's own units.
    function moved(prop, samples) {
        var worst = 0, i, d, now, was;
        for (i = 0; i < samples.length; i++) {
            now = prop.valueAtTime(samples[i].time, true);
            was = samples[i].value;
            if (was instanceof Array) {
                for (d = 0; d < was.length; d++) worst = Math.max(worst, Math.abs(now[d] - was[d]));
            } else {
                worst = Math.max(worst, Math.abs(now - was));
            }
        }
        return worst;
    }

    // Applies to the current selection and checks motion and untouched data.
    function applyAndCheck(name, get, curve, segments) {
        var before = dump(get());
        var selection = get().selectedKeys.join();
        var outside = outsideMotion(get(), segments);
        var reply = send(planFor(curve));
        if (!reply.ok) {
            check(name + ": applied", false, reply.error.message);
            return false;
        }
        var worst = 0, i;
        for (i = 0; i < segments.length; i++) {
            worst = Math.max(worst, segmentError(get(), curve, before[segments[i][0] - 1],
                before[segments[i][1] - 1], isSpatialProperty(get())));
        }
        check(name + ": motion follows the curve", worst <= 0.001, "error " + (worst * 100).toFixed(4) + "%");
        var problems = damage(before, dump(get()), segments);
        check(name + ": nothing else changed", problems === "", problems);
        if (outside.length) {
            var shift = moved(get(), outside);
            check(name + ": motion outside the selection unchanged", shift <= 0.01, "moved " + shift.toFixed(4));
        }
        check(name + ": same keys selected", get().selectedKeys.join() === selection, get().selectedKeys.join());
        return true;
    }

    try {
        $.evalFile(new File(root + "/host/main.jsx"));
        MF = $.global.MotionFlow;
        if (!app.project) app.newProject();
        comp = app.project.items.addComp("__MotionFlow_apply_test", 1000, 1000, 1, 40, 30);
        comp.openInViewer();
        node({ task: "plan", snapshot: { composition: { id: 0, frameDuration: 1 }, properties: [] },
               curve: curveObject(EASE) }); // fails early if Node.js cannot be used

        scenario("rotation", function (layer) {
            var get = transform(layer, "ADBE Rotate Z");
            var curves = [["ease", EASE], ["snappy", SNAPPY], ["asymmetric", ASYMMETRIC], ["overshoot", OVERSHOOT]];
            var i;
            addKeys(get, [1, 2, 4], [0, 360, -90]);
            select(get, [1, 2, 3]);
            for (i = 0; i < curves.length; i++) {
                applyAndCheck("rotation " + curves[i][0], get, curves[i][1], [[1, 2], [2, 3]]);
            }
        });

        scenario("scale", function (layer) {
            var get = transform(layer, "ADBE Scale");
            addKeys(get, [1, 3], [[100, 100, 100], [200, 50, 100]]);
            select(get, [1, 2]);
            applyAndCheck("scale", get, SNAPPY, [[1, 2]]);
        });

        scenario("curved position", function (layer) {
            var get = transform(layer, "ADBE Position");
            addKeys(get, [1, 3, 4], [[100, 500, 0], [800, 500, 0], [800, 900, 0]]);
            straighten(get);
            get().setSpatialTangentsAtKey(1, [0, 0, 0], [200, -400, 0]);
            get().setSpatialTangentsAtKey(2, [0, -400, 0], [0, 0, 0]);
            select(get, [1, 2, 3]);
            applyAndCheck("position", get, SNAPPY, [[1, 2], [2, 3]]);
            applyAndCheck("position asymmetric", get, ASYMMETRIC, [[1, 2], [2, 3]]);
        });

        scenario("3D position", function (layer) {
            layer.threeDLayer = true;
            var get = transform(layer, "ADBE Position");
            addKeys(get, [1, 3], [[100, 100, 0], [600, 400, 800]]);
            straighten(get);
            get().setSpatialTangentsAtKey(1, [0, 0, 0], [0, 0, 500]);
            select(get, [1, 2]);
            applyAndCheck("3D position", get, EASE, [[1, 2]]);
        });

        scenario("neighbours", function (layer) {
            var get = transform(layer, "ADBE Rotate Z");
            addKeys(get, [1, 2, 3, 4], [0, 100, 20, 200]);
            get().setTemporalEaseAtKey(1, [new KeyframeEase(5, 20)], [new KeyframeEase(40, 60)]);
            get().setTemporalEaseAtKey(2, [new KeyframeEase(15, 25)], [new KeyframeEase(15, 25)]);
            get().setInterpolationTypeAtKey(2, T.LINEAR, T.LINEAR);
            get().setInterpolationTypeAtKey(3, T.BEZIER, T.HOLD);
            get().setTemporalEaseAtKey(4, [new KeyframeEase(-30, 70)], [new KeyframeEase(10, 30)]);
            select(get, [2, 3]);
            applyAndCheck("linear and hold neighbours", get, SNAPPY, [[2, 3]]);
        });

        // Selected keys become Bezier on both sides; the motion next to them must not move.
        var nearby = [["rotation", "ADBE Rotate Z", [0, 120, 300, 90]],
                      ["position", "ADBE Position", [[100, 100, 0], [400, 150, 0], [450, 700, 0], [900, 600, 0]]]];
        var n;
        for (n = 0; n < nearby.length; n++) {
            (function (shape) {
                scenario("nearby " + shape[0], function (layer) {
                    var get = transform(layer, shape[1]), i, size;
                    addKeys(get, [1, 2, 4, 5], shape[2]);
                    if (shape[0] === "position") {
                        straighten(get);
                        get().setSpatialTangentsAtKey(1, [0, 0, 0], [50, 300, 0]);
                        get().setSpatialTangentsAtKey(2, [-250, 0, 0], [0, 0, 0]);
                        get().setSpatialTangentsAtKey(4, [0, -300, 0], [0, 0, 0]);
                    }
                    for (i = 1; i <= 4; i++) get().setInterpolationTypeAtKey(i, T.LINEAR, T.LINEAR);
                    size = get().keyOutTemporalEase(1).length;
                    var ease = [];
                    for (i = 0; i < size; i++) ease.push(new KeyframeEase(10, 70));
                    // Bezier far ends make the neighbouring segments sensitive to any change.
                    get().setTemporalEaseAtKey(1, ease, ease);
                    get().setTemporalEaseAtKey(4, ease, ease);
                    select(get, [2, 3]);
                    applyAndCheck("nearby " + shape[0], get, SNAPPY, [[2, 3]]);
                });
            }(nearby[n]));
        }

        scenario("continuity", function (layer) {
            var get = transform(layer, "ADBE Rotate Z"), i;
            addKeys(get, [1, 2, 3], [0, 100, 120]);
            for (i = 1; i <= 3; i++) {
                get().setInterpolationTypeAtKey(i, T.BEZIER, T.BEZIER);
                get().setTemporalContinuousAtKey(i, true);
                get().setTemporalAutoBezierAtKey(i, true);
            }
            select(get, [1, 2]);
            check("auto bezier was set before applying", get().keyTemporalAutoBezier(1) && get().keyTemporalAutoBezier(3));
            applyAndCheck("auto bezier keys", get, ASYMMETRIC, [[1, 2]]);
            info("written keys afterwards: continuous " + get().keyTemporalContinuous(1) + "/" +
                 get().keyTemporalContinuous(2) + ", auto " + get().keyTemporalAutoBezier(1) + "/" +
                 get().keyTemporalAutoBezier(2));
        });

        scenario("hold segment", function (layer) {
            var get = transform(layer, "ADBE Rotate Z");
            addKeys(get, [1, 2], [0, 100]);
            get().setInterpolationTypeAtKey(1, T.LINEAR, T.HOLD);
            select(get, [1, 2]);
            applyAndCheck("hold segment", get, EASE, [[1, 2]]);
        });

        scenario("opacity", function (layer) {
            var get = transform(layer, "ADBE Opacity");
            addKeys(get, [1, 2], [0, 100]);
            select(get, [1, 2]);
            check("overshoot past the limit is announced", planFor(OVERSHOOT).limited.length === 1);
            applyAndCheck("opacity overshoot at its limit", get, OVERSHOOT, [[1, 2]]);
            info("opacity near the overshoot peak reads " + get().valueAtTime(1.75, true).toFixed(3));
        });

        scenario("one frame", function (layer) {
            var get = transform(layer, "ADBE Rotate Z");
            addKeys(get, [1, 1 + comp.frameDuration], [0, 90]);
            select(get, [1, 2]);
            applyAndCheck("one frame segment", get, EASE, [[1, 2]]);
        });

        scenario("two properties", function (layer) {
            var rotation = transform(layer, "ADBE Rotate Z");
            var opacity = transform(layer, "ADBE Opacity");
            addKeys(rotation, [1, 2], [0, 90]);
            addKeys(opacity, [1, 2], [20, 80]);
            select(rotation, [1, 2]);
            select(opacity, [1, 2]);
            var first = dump(rotation())[0], second = dump(opacity())[0];
            var reply = send(planFor(SNAPPY));
            check("two properties applied", reply.ok && reply.data.properties === 2,
                  reply.ok ? reply.data.properties : reply.error.message);
            check("two properties follow the curve",
                  segmentError(rotation(), SNAPPY, first, dump(rotation())[1], false) <= 0.001 &&
                  segmentError(opacity(), SNAPPY, second, dump(opacity())[1], false) <= 0.001);
        });

        scenario("separated dimensions", function (layer) {
            transform(layer, "ADBE Position")().dimensionsSeparated = true;
            var get = transform(layer, "ADBE Position_0");
            addKeys(get, [1, 2], [100, 700]);
            select(get, [1, 2]);
            applyAndCheck("separated X overshoot", get, OVERSHOOT, [[1, 2]]);
        });

        scenario("roving", function (layer) {
            var get = transform(layer, "ADBE Position");
            addKeys(get, [1, 2, 3, 4], [[100, 100, 0], [200, 100, 0], [600, 100, 0], [600, 600, 0]]);
            straighten(get);
            get().setRovingAtKey(2, true);
            select(get, [1, 2, 3, 4]);
            applyAndCheck("segment beside roving keys", get, EASE, [[3, 4]]);
        });

        scenario("checkbox", function (layer) {
            layer.property("ADBE Effect Parade").addProperty("ADBE Checkbox Control");
            var get = function () {
                return layer.property("ADBE Effect Parade").property(1).property(1);
            };
            addKeys(get, [1, 2], [0, 1]);
            select(get, [1, 2]);
            var plan = planFor(EASE);
            check("hold-only property is skipped", plan.segmentCount === 0 && plan.skipped.length === 1,
                  plan.segmentCount + " segments");
        });

        scenario("deselected after reading", function (layer) {
            var get = transform(layer, "ADBE Rotate Z");
            addKeys(get, [1, 2], [0, 100]);
            select(get, [1, 2]);
            var plan = planFor(EASE);
            var before = dump(get());
            select(get, []);
            var reply = send(plan);
            check("deselected keys are refused", !reply.ok && reply.error.code === "SELECTION_CHANGED",
                  reply.ok ? "applied" : reply.error.code);
            check("deselected keys unchanged", damage(before, dump(get()), []) === "", damage(before, dump(get()), []));
        });

        var stretches = [200, 50, -100], s;
        for (s = 0; s < stretches.length; s++) {
            (function (stretch) {
                scenario("stretch " + stretch, function (layer) {
                    var get = transform(layer, "ADBE Rotate Z");
                    addKeys(get, [2, 5], [0, 100]);
                    layer.stretch = stretch;
                    if (stretch < 0) layer.startTime = 20;
                    select(get, [1, 2]);
                    info("stretch " + stretch + ": keys at " + get().keyTime(1).toFixed(3) + " s and " +
                         get().keyTime(2).toFixed(3) + " s");
                    applyAndCheck("stretch " + stretch, get, ASYMMETRIC, [[1, 2]]);
                });
            }(stretches[s]));
        }

        scenario("changed after reading", function (layer) {
            var get = transform(layer, "ADBE Rotate Z");
            addKeys(get, [1, 2], [0, 100]);
            select(get, [1, 2]);
            var plan = planFor(EASE);
            get().setValueAtKey(2, 50);
            var before = dump(get());
            var reply = send(plan);
            check("changed keys are refused", !reply.ok && reply.error.code === "SELECTION_CHANGED",
                  reply.ok ? "applied" : reply.error.code);
            check("refused apply changed nothing", same(dump(get()), before));
        });

        // Forces the final check to fail, so every written key has to be restored.
        var rollback = function (name, prepare) {
            scenario(name, function (layer) {
                var get = transform(layer, "ADBE Rotate Z");
                addKeys(get, [1, 2, 3], [0, 100, 20]);
                prepare(get);
                select(get, [1, 2, 3]);
                var before = dump(get());
                var plan = planFor(SNAPPY);
                plan.properties[0].checks[0].value += 1000;
                var reply = send(plan);
                check(name + ": failure is reported", !reply.ok && reply.error.code === "APPLY_FAILED" &&
                      reply.error.message.indexOf("motion would not match") >= 0,
                      reply.ok ? "applied" : reply.error.code + ": " + reply.error.message);
                check(name + ": every key restored", damage(before, dump(get()), []) === "",
                      damage(before, dump(get()), []));
            });
        };

        rollback("rollback with mixed keys", function (get) {
            var i;
            for (i = 1; i <= 3; i++) get().setInterpolationTypeAtKey(i, T.BEZIER, T.BEZIER);
            get().setTemporalContinuousAtKey(2, true);
            get().setInterpolationTypeAtKey(3, T.LINEAR, T.HOLD);
        });

        rollback("rollback with auto bezier keys", function (get) {
            var i;
            for (i = 1; i <= 3; i++) {
                get().setInterpolationTypeAtKey(i, T.BEZIER, T.BEZIER);
                get().setTemporalContinuousAtKey(i, true);
                get().setTemporalAutoBezierAtKey(i, true);
            }
        });

        var shapes = [["rotation", "ADBE Rotate Z", [0, 270]], ["position", "ADBE Position", [[100, 100, 0], [700, 600, 0]]]];
        for (s = 0; s < shapes.length; s++) {
            (function (shape) {
                scenario("inspect " + shape[0], function (layer) {
                    var get = transform(layer, shape[1]);
                    addKeys(get, [1, 3], shape[2]);
                    if (shape[0] === "position") straighten(get);
                    get().setInterpolationTypeAtKey(1, T.LINEAR, T.LINEAR);
                    get().setInterpolationTypeAtKey(2, T.LINEAR, T.LINEAR);
                    select(get, [1, 2]);
                    var round, snapshot, found, values, result, c;
                    var names = ["linear keys", "applied curve", "one linear side"];
                    for (round = 0; round < 3; round++) {
                        if (round === 1) send(planFor(ASYMMETRIC));
                        if (round === 2) get().setInterpolationTypeAtKey(1, T.LINEAR, T.LINEAR);
                        snapshot = read();
                        found = node({ task: "inspect", snapshot: snapshot });
                        var label = "inspect " + shape[0] + ", " + names[round];
                        if (found.inspection.options.length !== 1) {
                            check(label, false, "no single curve: " + found.inspection.reason);
                            continue;
                        }
                        c = found.inspection.options[0].curve;
                        values = host("sampleValues", found.request);
                        if (!values.ok) {
                            check(label, false, values.error.message);
                            continue;
                        }
                        result = node({ task: "compare", snapshot: snapshot, option: found.inspection.options[0],
                                        values: values.data.values });
                        check(label + " matches After Effects", result.matches,
                              "error " + (result.error * 100).toFixed(4) + "%");
                        var keys = dump(get());
                        var miss = segmentError(get(), [c.x1, c.y1, c.x2, c.y2], keys[0], keys[1],
                                                isSpatialProperty(get()));
                        check(label + " independent check", miss <= 0.001, "error " + (miss * 100).toFixed(4) + "%");
                        info(label + ": " + [c.x1, c.y1, c.x2, c.y2].join(", "));
                        if (round === 1) {
                            check(label + " equals what was applied",
                                  Math.abs(c.x1 - 0.2) < 0.001 && Math.abs(c.y1 - 0.7) < 0.001 &&
                                  Math.abs(c.x2 - 0.4) < 0.001 && Math.abs(c.y2 - 1) < 0.001);
                        }
                    }
                });
            }(shapes[s]));
        }

        scenario("many keys", function (layer) {
            var get = transform(layer, "ADBE Rotate Z"), times = [], values = [], all = [], i;
            for (i = 0; i < 500; i++) {
                times.push(i * comp.frameDuration * 2);
                values.push((i * 37) % 101);
                all.push(i + 1);
            }
            get().setValuesAtTimes(times, values);
            select(get, all);
            var started = new Date().getTime();
            var plan = planFor(EASE);
            var planned = new Date().getTime();
            var reply = send(plan);
            var finished = new Date().getTime();
            check("500 keys applied", reply.ok && reply.data.keys === 500,
                  reply.ok ? reply.data.keys + " keys" : reply.error.message);
            var keys = dump(get()), picks = [0, 249, 498], worst = 0;
            for (i = 0; i < picks.length; i++) {
                worst = Math.max(worst, segmentError(get(), EASE, keys[picks[i]], keys[picks[i] + 1], false));
            }
            check("500 keys follow the curve", worst <= 0.001, "error " + (worst * 100).toFixed(4) + "%");
            info("500 keys: read and plan " + ((planned - started) / 1000).toFixed(1) + " s, apply " +
                 ((finished - planned) / 1000).toFixed(1) + " s");
        });
    } catch (e) {
        check("setup", false, e.toString() + " line " + e.line);
    } finally {
        if (comp) comp.remove();
    }

    report.splice(1, 0, failures === 0 ? "ALL PASSED" : failures + " FAILED");
    var win = new Window("dialog", "MotionFlow apply test results");
    var box = win.add("edittext", undefined, report.join("\n"), { multiline: true, scrolling: true });
    box.preferredSize = [560, 480];
    win.add("button", undefined, "Close", { name: "ok" });
    win.show();
}());
