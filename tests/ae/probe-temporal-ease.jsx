/*
    MotionFlow API probe. Run in After Effects: File > Scripts > Run Script File.
    Creates a temporary composition, tests the curve-to-KeyframeEase model against
    After Effects' own valueAtTime(), then removes the composition.
*/
(function () {
    var CURVES = [
        ["ease", [0.33, 0, 0.67, 1]],
        ["snappy", [0.9, 0.05, 0.1, 0.95]],
        ["asymmetric", [0.2, 0.7, 0.4, 1]],
        ["overshoot", [0.34, 1.56, 0.64, 1]]
    ];
    var T0 = 1, T1 = 3, SAMPLES = 40, LIMIT = 0.001; // 0.1 percent
    var report = ["After Effects " + app.version];

    function bez(a, b, c, d, u) {
        var v = 1 - u;
        return v * v * v * a + 3 * v * v * u * b + 3 * v * u * u * c + u * u * u * d;
    }

    // Normalized curve output y for normalized time x.
    function curveY(c, x) {
        var low = 0, high = 1, u = 0.5, i;
        for (i = 0; i < 60; i++) {
            u = (low + high) / 2;
            if (bez(0, c[0], c[2], 1, u) < x) low = u; else high = u;
        }
        return bez(0, c[1], c[3], 1, u);
    }

    function dimensionsOf(prop) {
        if (prop.propertyValueType === PropertyValueType.TwoD) return 2;
        if (prop.propertyValueType === PropertyValueType.ThreeD) return 3;
        return 1;
    }

    // changes: value change per ease dimension (path length for spatial).
    function applyCurve(prop, c, changes) {
        var outEase = [], inEase = [], d;
        var dt = T1 - T0;
        for (d = 0; d < dimensionsOf(prop); d++) {
            outEase.push(new KeyframeEase(changes[d] / dt * c[1] / c[0], c[0] * 100));
            inEase.push(new KeyframeEase(changes[d] / dt * (1 - c[3]) / (1 - c[2]), (1 - c[2]) * 100));
        }
        prop.setTemporalEaseAtKey(1, prop.keyInTemporalEase(1), outEase);
        prop.setTemporalEaseAtKey(2, inEase, prop.keyOutTemporalEase(2));
    }

    function freshKeys(prop, a, b) {
        while (prop.numKeys > 0) prop.removeKey(1);
        prop.setValueAtTime(T0, a);
        prop.setValueAtTime(T1, b);
    }

    function verdict(name, worst) {
        report.push((worst <= LIMIT ? "PASS " : "FAIL ") + name + "  max error " +
                    (worst * 100).toFixed(4) + "%");
    }

    function attempt(name, work) {
        try {
            work();
        } catch (e) {
            report.push("ERROR " + name + ": " + e.toString() + " (line " + e.line + ")");
        }
    }

    // Non-spatial properties: each dimension follows its own change.
    function testValues(label, prop, a, b) {
        var k;
        function one(entry) {
            attempt(label + " " + entry[0], function () {
                var c = entry[1], changes = [], worst = 0, scale = 0, i, d, y, value, from, to;
                var isArray = a instanceof Array;
                for (d = 0; d < (isArray ? a.length : 1); d++) {
                    changes.push(isArray ? b[d] - a[d] : b - a);
                    scale = Math.max(scale, Math.abs(changes[d]));
                }
                freshKeys(prop, a, b);
                applyCurve(prop, c, changes);
                for (i = 0; i <= SAMPLES; i++) {
                    y = curveY(c, i / SAMPLES);
                    value = prop.valueAtTime(T0 + (T1 - T0) * i / SAMPLES, false);
                    for (d = 0; d < changes.length; d++) {
                        from = isArray ? a[d] : a;
                        to = from + changes[d] * y;
                        worst = Math.max(worst, Math.abs((isArray ? value[d] : value) - to) / scale);
                    }
                }
                verdict(label + " " + entry[0], worst);
            });
        }
        for (k = 0; k < CURVES.length; k++) one(CURVES[k]);
    }

    // Spatial property: progress is distance travelled along the path.
    function testSpatial(label, prop, a, b, outTan, inTan) {
        var k;
        function point(u) {
            var p = [], d;
            for (d = 0; d < a.length; d++) p.push(bez(a[d], a[d] + outTan[d], b[d] + inTan[d], b[d], u));
            return p;
        }
        function distance(p, q) {
            var sum = 0, d;
            for (d = 0; d < p.length; d++) sum += (p[d] - q[d]) * (p[d] - q[d]);
            return Math.sqrt(sum);
        }
        var STEPS = 4000, table = [0], previous = point(0), next, i;
        for (i = 1; i <= STEPS; i++) {
            next = point(i / STEPS);
            table.push(table[i - 1] + distance(previous, next));
            previous = next;
        }
        var length = table[STEPS];

        function pointAtDistance(s) {
            var low = 0, high = STEPS, mid;
            while (high - low > 1) {
                mid = Math.floor((low + high) / 2);
                if (table[mid] < s) low = mid; else high = mid;
            }
            var span = table[high] - table[low];
            return point((low + (span ? (s - table[low]) / span : 0)) / STEPS);
        }

        function one(entry) {
            attempt(label + " " + entry[0], function () {
                var c = entry[1], worst = 0, j, expected;
                freshKeys(prop, a, b);
                for (j = 1; j <= 2; j++) {
                    prop.setSpatialAutoBezierAtKey(j, false);
                    prop.setSpatialContinuousAtKey(j, false);
                }
                prop.setSpatialTangentsAtKey(1, [0, 0, 0], outTan);
                prop.setSpatialTangentsAtKey(2, inTan, [0, 0, 0]);
                var before = prop.keyOutSpatialTangent(1).join() + prop.keyInSpatialTangent(2).join();
                applyCurve(prop, c, [length]);
                var after = prop.keyOutSpatialTangent(1).join() + prop.keyInSpatialTangent(2).join();
                for (j = 0; j <= SAMPLES; j++) {
                    expected = pointAtDistance(curveY(c, j / SAMPLES) * length);
                    worst = Math.max(worst, distance(prop.valueAtTime(T0 + (T1 - T0) * j / SAMPLES, false),
                                                     expected) / length);
                }
                verdict(label + " " + entry[0], worst);
                if (before !== after) report.push("FAIL spatial tangents changed (" + label + ")");
            });
        }
        // Overshoot is excluded here and recorded separately below.
        for (k = 0; k < 3; k++) one(CURVES[k]);
    }

    function typeName(t) {
        if (t === KeyframeInterpolationType.LINEAR) return "LINEAR";
        if (t === KeyframeInterpolationType.HOLD) return "HOLD";
        return "BEZIER";
    }

    function testSideEffects(prop) {
        attempt("side effects", function () {
            while (prop.numKeys > 0) prop.removeKey(1);
            prop.setValueAtTime(1, 0);
            prop.setValueAtTime(2, 100);
            prop.setValueAtTime(3, 50);
            prop.setInterpolationTypeAtKey(2, KeyframeInterpolationType.LINEAR, KeyframeInterpolationType.LINEAR);
            prop.setTemporalEaseAtKey(2, prop.keyInTemporalEase(2), [new KeyframeEase(10, 40)]);
            report.push("INFO after setTemporalEaseAtKey on a linear key: in=" +
                        typeName(prop.keyInInterpolationType(2)) + " out=" +
                        typeName(prop.keyOutInterpolationType(2)));
            prop.setInterpolationTypeAtKey(2, KeyframeInterpolationType.LINEAR, KeyframeInterpolationType.BEZIER);
            var ease = prop.keyOutTemporalEase(2)[0];
            report.push("INFO after restoring in=LINEAR: out speed=" + ease.speed.toFixed(4) +
                        " (set 10), influence=" + ease.influence.toFixed(4) + " (set 40)");
        });
    }

    function testSpatialNegative(prop) {
        attempt("spatial negative speed", function () {
            freshKeys(prop, [100, 100, 0], [700, 100, 0]);
            prop.setTemporalEaseAtKey(1, prop.keyInTemporalEase(1), [new KeyframeEase(-500, 33)]);
            report.push("INFO spatial speed set to -500 reads back as " +
                        prop.keyOutTemporalEase(1)[0].speed);
        });
    }

    var comp = null;
    app.beginUndoGroup("MotionFlow probe");
    try {
        if (!app.project) app.newProject();
        comp = app.project.items.addComp("__MotionFlow_probe", 1000, 1000, 1, 10, 30);
        var layer = comp.layers.addShape();
        // Look each property up again before each test.
        var transform = function (name) {
            return layer.property("ADBE Transform Group").property(name);
        };
        testValues("1D rotation", transform("ADBE Rotate Z"), 0, 360);
        testValues("1D decreasing", transform("ADBE Rotate Z"), 100, -50);
        testValues("multi-D scale", transform("ADBE Scale"), [100, 100, 100], [200, 50, 100]);
        testSpatial("spatial straight", transform("ADBE Position"),
                    [100, 100, 0], [700, 500, 0], [0, 0, 0], [0, 0, 0]);
        testSpatial("spatial curved", transform("ADBE Position"),
                    [100, 500, 0], [800, 500, 0], [200, -400, 0], [0, -400, 0]);
        testSpatialNegative(transform("ADBE Position"));
        testSideEffects(transform("ADBE Rotate Z"));
    } catch (e) {
        report.push("ERROR setup: " + e.toString() + " (line " + e.line + ")");
    } finally {
        if (comp) comp.remove();
        app.endUndoGroup();
    }

    var win = new Window("dialog", "MotionFlow probe results");
    var box = win.add("edittext", undefined, report.join("\n"), { multiline: true, scrolling: true });
    box.preferredSize = [520, 420];
    win.add("button", undefined, "Close", { name: "ok" });
    win.show();
}());
