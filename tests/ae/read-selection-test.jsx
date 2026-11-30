/*
    MotionFlow Milestone 3 test. Run in After Effects: File > Scripts > Run Script File.
    Builds a temporary composition, selects keyframes, reads them with the extension's
    own host code, compares the result with After Effects, then removes the composition.
    Keep this file inside the project folder.
*/
(function () {
    var root = new File($.fileName).parent.parent.parent.fsName;
    var report = ["After Effects " + app.version];
    var failures = 0;

    function check(name, condition, detail) {
        if (!condition) failures++;
        report.push((condition ? "PASS " : "FAIL ") + name + (condition || detail === undefined ? "" : "  got: " + detail));
    }

    function near(a, b) {
        return typeof a === "number" && Math.abs(a - b) < 0.001;
    }

    var comp = null;
    app.beginUndoGroup("MotionFlow read test");
    try {
        $.evalFile(new File(root + "/host/main.jsx"));
        var MF = $.global.MotionFlow;

        var read = function () {
            // The reply is produced by our own host code, so eval is safe here.
            var reply = eval("(" + MF.dispatch("readSelection", {}) + ")");
            if (!reply.ok) throw new Error(reply.error.message);
            return reply.data;
        };

        if (!app.project) app.newProject();
        comp = app.project.items.addComp("__MotionFlow_read_test", 500, 500, 1, 10, 30);
        comp.openInViewer();

        // Each scenario uses a new layer, so earlier selections cannot interfere.
        var scenario = function (name, work) {
            var layer = null;
            try {
                layer = comp.layers.addShape();
                layer.name = "Test";
                work(layer);
            } catch (e) {
                check(name, false, e.toString() + " (line " + e.line + ")");
            } finally {
                if (layer) layer.remove();
            }
        };

        // Look properties up again every time: After Effects can invalidate references.
        var transform = function (layer, matchName) {
            return layer.property("ADBE Transform Group").property(matchName);
        };

        var addKeys = function (prop, values) {
            var i;
            for (i = 0; i < values.length; i++) prop.setValueAtTime(i + 1, values[i]);
        };

        var select = function (prop, indices) {
            var i;
            // Clear first, so only the listed keys are selected.
            for (i = 1; i <= prop.numKeys; i++) prop.setSelectedAtKey(i, false);
            for (i = 0; i < indices.length; i++) prop.setSelectedAtKey(indices[i], true);
        };

        scenario("rotation", function (layer) {
            var prop = transform(layer, "ADBE Rotate Z");
            addKeys(prop, [0, 90, 45]);
            prop.setTemporalEaseAtKey(2, [new KeyframeEase(20, 40)], [new KeyframeEase(30, 50)]);
            select(prop, [1, 2, 3]);
            var data = read();
            check("one property found", data.properties.length === 1, data.properties.length);
            var p = data.properties[0];
            check("no read error", !p.readError, p.readError);
            check("type OneD", p.valueType === "OneD", p.valueType);
            check("three keys", p.keys.length === 3, p.keys.length);
            var k = p.keys[1];
            check("key index, time, value", k.index === 2 && near(k.time, 2) && near(k.value, 90), [k.index, k.time, k.value].join());
            check("incoming ease", near(k.inEase[0].speed, 20) && near(k.inEase[0].influence, 40), k.inEase[0].speed + "/" + k.inEase[0].influence);
            check("outgoing ease", near(k.outEase[0].speed, 30) && near(k.outEase[0].influence, 50), k.outEase[0].speed + "/" + k.outEase[0].influence);
            check("bezier types", k.inType === "bezier" && k.outType === "bezier", k.inType + "/" + k.outType);
            check("path ends at property", p.path[p.path.length - 1].matchName === "ADBE Rotate Z");
            check("layer name", p.layer.name === "Test", p.layer.name);
            check("reading changed nothing", prop.numKeys === 3 && near(prop.keyTime(2), 2) &&
                  near(prop.keyOutTemporalEase(2)[0].speed, 30));
        });

        scenario("linear and hold", function (layer) {
            var prop = transform(layer, "ADBE Rotate Z");
            addKeys(prop, [0, 90]);
            prop.setInterpolationTypeAtKey(1, KeyframeInterpolationType.LINEAR, KeyframeInterpolationType.HOLD);
            prop.setInterpolationTypeAtKey(2, KeyframeInterpolationType.LINEAR, KeyframeInterpolationType.LINEAR);
            select(prop, [1, 2]);
            var keys = read().properties[0].keys;
            check("hold and linear types", keys[0].outType === "hold" && keys[1].inType === "linear", keys[0].outType + "/" + keys[1].inType);
        });

        scenario("scale", function (layer) {
            var prop = transform(layer, "ADBE Scale");
            addKeys(prop, [[100, 100, 100], [200, 50, 100]]);
            select(prop, [1, 2]);
            var p = read().properties[0];
            var expected = p.valueType === "TwoD" ? 2 : 3;
            check("scale ease per dimension", p.keys[0].outEase.length === expected, p.keys[0].outEase.length);
            check("scale value is a list", p.keys[1].value instanceof Array && near(p.keys[1].value[0], 200), p.keys[1].value);
        });

        scenario("position with roving key", function (layer) {
            var prop = transform(layer, "ADBE Position");
            addKeys(prop, [[50, 50, 0], [200, 300, 0], [450, 100, 0]]);
            prop.setRovingAtKey(2, true);
            select(prop, [1, 2, 3]);
            var p = read().properties[0];
            check("position is spatial", p.valueType.indexOf("_SPATIAL") > 0, p.valueType);
            check("position has one ease", p.keys[0].outEase.length === 1, p.keys[0].outEase.length);
            check("roving detected", p.keys[1].roving === true && p.keys[0].roving === false, p.keys[1].roving);
            check("spatial tangents read", p.keys[0].outTangent instanceof Array && p.keys[0].outTangent.length > 1);
        });

        scenario("gap in selection", function (layer) {
            var prop = transform(layer, "ADBE Rotate Z");
            addKeys(prop, [0, 10, 20]);
            select(prop, [1, 3]);
            var p = read().properties[0];
            check("only selected keys read", p.selectedKeys.join() === "1,3" && p.keys.length === 2, p.selectedKeys.join());
        });

        scenario("expression", function (layer) {
            var prop = transform(layer, "ADBE Rotate Z");
            addKeys(prop, [0, 10]);
            prop.expression = "value;";
            select(prop, [1, 2]);
            check("expression detected", read().properties[0].hasExpression === true);
        });

        scenario("two properties", function (layer) {
            addKeys(transform(layer, "ADBE Rotate Z"), [0, 10]);
            addKeys(transform(layer, "ADBE Opacity"), [0, 100]);
            select(transform(layer, "ADBE Rotate Z"), [1, 2]);
            select(transform(layer, "ADBE Opacity"), [1, 2]);
            var data = read();
            check("two properties found", data.properties.length === 2, data.properties.length);
        });

        scenario("separated dimensions", function (layer) {
            transform(layer, "ADBE Position").dimensionsSeparated = true;
            addKeys(transform(layer, "ADBE Position_0"), [0, 300]);
            select(transform(layer, "ADBE Position_0"), [1, 2]);
            var data = read();
            check("separated X found", data.properties.length === 1 && data.properties[0].valueType === "OneD",
                  data.properties.length ? data.properties[0].valueType : 0);
        });

        scenario("color", function (layer) {
            layer.property("ADBE Effect Parade").addProperty("ADBE Color Control");
            var color = function () {
                return layer.property("ADBE Effect Parade").property(1).property(1);
            };
            addKeys(color(), [[1, 0, 0, 1], [0, 1, 0, 1]]);
            select(color(), [1, 2]);
            var p = read().properties[0];
            check("color reported, keys not read", p.valueType === "COLOR" && p.keys.length === 0, p.valueType);
        });

        scenario("nothing selected", function (layer) {
            addKeys(transform(layer, "ADBE Rotate Z"), [0, 10]);
            layer.selected = false;
            var data = read();
            check("no keyframes reported", data.properties.length === 0, data.properties.length);
        });
    } catch (e) {
        check("setup", false, e.toString() + " (line " + e.line + ")");
    } finally {
        if (comp) comp.remove();
        app.endUndoGroup();
    }

    report.splice(1, 0, failures === 0 ? "ALL PASSED" : failures + " FAILED");
    var win = new Window("dialog", "MotionFlow read test results");
    var box = win.add("edittext", undefined, report.join("\n"), { multiline: true, scrolling: true });
    box.preferredSize = [520, 420];
    win.add("button", undefined, "Close", { name: "ok" });
    win.show();
}());
