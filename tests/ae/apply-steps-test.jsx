/*
    MotionFlow apply test, in small steps. Run in After Effects: File > Scripts > Run Script File,
    in a new, empty project.

    It applies a curve to 10, 50, 100, 250 and 500 test keyframes with the extension's own host
    code, asking before each larger step. It starts no other programs.

    Every step is written to motionflow-apply-log.txt on the Desktop BEFORE it runs, so if
    After Effects crashes or hangs, the last line shows where.

    Needs: Edit > Preferences > Scripting & Expressions >
    "Allow Scripts to Write Files and Access Network". Keep this file inside the project folder.
*/
(function () {
    var SIZES = [10, 50, 100, 250, 500];
    var EASE = [0.33, 0, 0.67, 1];
    var FRACTIONS = [0.1, 0.25, 0.5, 0.75, 0.9];
    var TITLE = "MotionFlow apply test";

    var root = new File($.fileName).parent.parent.parent.fsName;
    var log = new File(Folder.desktop.fsName + "/motionflow-apply-log.txt");
    var started = new Date().getTime();
    var T = KeyframeInterpolationType;
    var MF = null;
    var comp = null;

    function seconds(since) {
        return ((new Date().getTime() - since) / 1000).toFixed(1) + " s";
    }

    function openLog(mode) {
        try {
            log.encoding = "UTF-8";
            return log.open(mode);
        } catch (e) {
            return false;
        }
    }

    // The file is closed after every line, so the last line survives a crash.
    function step(text) {
        if (!openLog("a")) return;
        log.writeln(seconds(started) + "  " + text);
        log.close();
    }

    function memory() {
        try {
            return Math.round(app.memoryInUse / 1048576) + " MB in use";
        } catch (e) {
            return "memory unknown";
        }
    }

    // Our own code produced these texts, so eval is safe here.
    function parse(text) {
        return eval("(" + text + ")");
    }

    function must(condition, problem) {
        if (!condition) throw new Error(problem);
    }

    /* ---- independent mathematics, so the extension is not checked against itself ---- */

    function bez(a, b, c, d, u) {
        var v = 1 - u;
        return v * v * v * a + 3 * v * v * u * b + 3 * v * u * u * c + u * u * u * d;
    }

    function curveY(x) {
        var low = 0, high = 1, u = 0.5, i;
        for (i = 0; i < 60; i++) {
            u = (low + high) / 2;
            if (bez(0, EASE[0], EASE[2], 1, u) < x) low = u; else high = u;
        }
        return bez(0, EASE[1], EASE[3], 1, u);
    }

    /*
        What the panel plans for this curve on Linear keys of a one-dimensional property
        (a unit test compares it with core/applyPlan.js). Both ease speeds are 0 here.
    */
    function planFor(snapshot) {
        var property = snapshot.properties[0];
        var keys = property.keys;
        var changes = [], checks = [], i, f, from, to, duration, change;
        for (i = 0; i < keys.length; i++) {
            changes.push({
                index: keys[i].index,
                expected: keys[i],
                // The outer sides of the first and last key move nothing; they keep their numbers.
                inEase: i === 0 ? keys[i].inEase : [{ speed: 0, influence: 100 * (1 - EASE[2]) }],
                outEase: i === keys.length - 1 ? keys[i].outEase : [{ speed: 0, influence: 100 * EASE[0] }]
            });
        }
        for (i = 0; i < keys.length - 1; i++) {
            from = keys[i];
            to = keys[i + 1];
            duration = to.time - from.time;
            change = to.value - from.value;
            for (f = 0; f < FRACTIONS.length; f++) {
                checks.push({
                    time: from.time + duration * FRACTIONS[f],
                    value: from.value + change * curveY(FRACTIONS[f]),
                    tolerance: Math.abs(change) * 0.001 + 0.0001
                });
            }
        }
        return {
            compositionId: snapshot.composition.id,
            properties: [{
                label: "Test rotation",
                address: {
                    layerId: property.layer.id,
                    layerIndex: property.layer.index,
                    layerName: property.layer.name,
                    path: property.path
                },
                spatial: false,
                totalKeys: property.totalKeys,
                keys: changes,
                checks: checks,
                keep: []
            }]
        };
    }

    // Sends the plan written out as text, the way the panel sends it.
    function send(plan) {
        step("write the plan as text");
        var literal = MF.toJson(plan);
        step("run apply with " + literal.length + " characters of text");
        var reply = eval("$.global.MotionFlow.dispatch(\"applyPlan\"," + literal + ")");
        step("read the reply");
        return parse(reply);
    }

    function allKeys(prop, type) {
        var i;
        for (i = 1; i <= prop.numKeys; i++) {
            if (prop.keyInInterpolationType(i) !== type || prop.keyOutInterpolationType(i) !== type) return false;
        }
        return true;
    }

    function run(size) {
        var begun = new Date().getTime();
        var layer = null;
        var times = [], values = [], i, f, prop, text, reply, plan, result, applyStarted, applyTime;

        // Looked up again every time: After Effects can invalidate property references.
        function get() {
            return layer.property("ADBE Transform Group").property("ADBE Rotate Z");
        }

        step("---- " + size + " keyframes ---- " + memory());
        app.beginUndoGroup("MotionFlow test setup");
        try {
            step("add a test layer");
            layer = comp.layers.addShape();
            layer.name = "Test";
            step("create " + size + " keyframes");
            for (i = 0; i < size; i++) {
                times.push(i * comp.frameDuration * 2);
                values.push((i * 37) % 101);
            }
            get().setValuesAtTimes(times, values);
            step("make them linear");
            for (i = 1; i <= size; i++) get().setInterpolationTypeAtKey(i, T.LINEAR, T.LINEAR);
            step("select them");
            for (i = 1; i <= size; i++) get().setSelectedAtKey(i, true);
        } finally {
            app.endUndoGroup();
        }

        step("read the selection");
        text = MF.dispatch("readSelection", {});
        step("read the reply (" + text.length + " characters)");
        reply = parse(text);
        must(reply.ok, reply.ok ? "" : reply.error.message);
        must(reply.data.properties.length === 1 && reply.data.properties[0].keys.length === size,
            "the selection was not read as one property with " + size + " keys");

        if (size === SIZES[0]) {
            step("restore check: send a plan that must fail");
            plan = planFor(reply.data);
            plan.properties[0].checks[0].value += 1000;
            result = send(plan);
            must(!result.ok && result.error.code === "APPLY_FAILED",
                "restore check: expected APPLY_FAILED, got " + (result.ok ? "success" : result.error.code +
                " " + result.error.message));
            must(allKeys(get(), T.LINEAR), "restore check: keys were not restored");
            step("restore check passed");
        }

        step("build the plan");
        plan = planFor(reply.data);
        applyStarted = new Date().getTime();
        result = send(plan);
        applyTime = seconds(applyStarted);
        must(result.ok, result.ok ? "" : result.error.code + ": " + result.error.message);
        must(result.data.keys === size, "applied to " + result.data.keys + " keys");

        step("check keyframes");
        prop = get();
        must(prop.numKeys === size, "the number of keys changed");
        must(allKeys(prop, T.BEZIER), "not every key is Bezier");
        for (i = 0; i < size; i++) {
            must(Math.abs(prop.keyTime(i + 1) - times[i]) < 0.0001, "time of key " + (i + 1) + " changed");
            must(Math.abs(prop.keyValue(i + 1) - values[i]) < 0.0001, "value of key " + (i + 1) + " changed");
        }
        step("check the motion");
        var picks = [0, Math.floor(size / 2), size - 2];
        for (i = 0; i < picks.length; i++) {
            var a = picks[i], change = values[a + 1] - values[a];
            for (f = 1; f < 20; f++) {
                var time = times[a] + (times[a + 1] - times[a]) * f / 20;
                var miss = Math.abs(get().valueAtTime(time, true) - (values[a] + change * curveY(f / 20)));
                must(miss <= Math.abs(change) * 0.001 + 0.0001,
                    "motion after key " + (a + 1) + " is off by " + miss);
            }
        }

        step("remove the test layer");
        layer.remove();
        var line = size + " keyframes: PASSED (apply " + applyTime + ", whole step " + seconds(begun) + ")";
        step(line + " " + memory());
        return line;
    }

    if (app.project && app.project.numItems > 0) {
        alert("Please save your work, choose File > New > New Project, then run this again.", TITLE);
        return;
    }
    if (!openLog("w")) {
        alert("Cannot write the log file. Turn on Edit > Preferences > Scripting & Expressions > " +
            "Allow Scripts to Write Files and Access Network.", TITLE);
        return;
    }
    log.writeln(TITLE + ", After Effects " + app.version + ", " + $.os);
    log.close();
    if (!confirm("This applies a curve to 10, 50, 100, 250 and 500 test keyframes, asking before each " +
            "larger step.\n\nAfter Effects may crash or stop responding, so save and close other work.\n\n" +
            "Every step is written to motionflow-apply-log.txt on your Desktop.\n\nStart?", false, TITLE)) {
        step("cancelled before starting");
        return;
    }

    var results = [];
    var i;
    try {
        step("load the host scripts");
        $.evalFile(new File(root + "/host/main.jsx"));
        MF = $.global.MotionFlow;
        MF.trace = step;
        step("create a test composition");
        if (!app.project) app.newProject();
        comp = app.project.items.addComp("__MotionFlow_apply_test", 1000, 1000, 1, 40, 30);
        comp.openInViewer();

        for (i = 0; i < SIZES.length; i++) {
            if (i > 0 && !confirm(results[results.length - 1] + "\n\nContinue with " + SIZES[i] +
                    " keyframes?", false, TITLE)) {
                results.push("Stopped before " + SIZES[i] + " keyframes.");
                break;
            }
            results.push(run(SIZES[i]));
        }
        step("remove the test composition");
        comp.remove();
    } catch (e) {
        // The test composition is left in place, so the state can be inspected.
        results.push("FAILED: " + e.toString() + " (line " + e.line + ")");
        step(results[results.length - 1]);
    } finally {
        // The panel shares these host scripts, so it must not keep writing to the log.
        if (MF) MF.trace = function () {};
    }
    step("test script finished " + memory());
    alert(results.join("\n") + "\n\nLog: " + log.fsName, TITLE);
}());
