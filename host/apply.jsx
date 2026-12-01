// ExtendScript (ES3). Writes a plan made by core/applyPlan.js: completely, or not at all.
// It changes only temporal ease, interpolation type and temporal continuity of planned keys.
(function () {
    var MF = $.global.MotionFlow;

    var UNCHANGED = 0.000001; // comparing data that must be identical
    var WRITTEN = 0.001;      // comparing ease that After Effects stored for us

    var FIXED_FIELDS = ["time", "value"];
    var SPATIAL_FIELDS = ["roving", "inTangent", "outTangent", "spatialContinuous", "spatialAutoBezier"];

    function changedError() {
        return MF.error("SELECTION_CHANGED",
            "The keyframes or their selection changed after they were read. Nothing was changed. Try again.");
    }

    // Deep comparison of plain data, with a small tolerance for numbers.
    MF.same = function (actual, expected, tolerance) {
        var i, key;
        if (typeof expected === "number") {
            return typeof actual === "number" &&
                Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected));
        }
        if (expected === null || typeof expected !== "object") return actual === expected;
        if (actual === null || typeof actual !== "object") return false;
        if (expected instanceof Array) {
            if (actual.length !== expected.length) return false;
            for (i = 0; i < expected.length; i++) {
                if (!MF.same(actual[i], expected[i], tolerance)) return false;
            }
            return true;
        }
        for (key in expected) {
            if (expected.hasOwnProperty(key) && !MF.same(actual[key], expected[key], tolerance)) return false;
        }
        return true;
    };

    function activeComp(id) {
        var comp = app.project ? app.project.activeItem : null;
        if (!comp || !(comp instanceof CompItem)) {
            throw MF.error("NO_COMPOSITION",
                "No active composition. Click the composition's timeline, then try again.");
        }
        if (comp.id !== id) throw changedError();
        return comp;
    }

    function findLayer(comp, address) {
        var i, layer;
        for (i = 1; i <= comp.numLayers; i++) {
            layer = comp.layer(i);
            if (address.layerId !== null) {
                if (layer.id === address.layerId) return layer;
            } else if (i === address.layerIndex && layer.name === address.layerName) {
                return layer;
            }
        }
        throw changedError();
    }

    function child(group, step) {
        var found = null;
        try {
            found = group.property(step.index);
        } catch (e) {
            found = null;
        }
        if (!found || found.matchName !== step.matchName) found = group.property(step.matchName);
        if (!found || found.matchName !== step.matchName || found.name !== step.name) throw changedError();
        return found;
    }

    // Looked up again every time: After Effects can invalidate property references.
    function findProperty(comp, address) {
        var node = findLayer(comp, address);
        var i;
        for (i = 0; i < address.path.length; i++) node = child(node, address.path[i]);
        return node;
    }

    // Throws unless the keyframes are exactly as they were when the panel read them.
    function checkUnchanged(prop, item) {
        var i, key;
        if (prop.expressionEnabled === true || prop.numKeys !== item.totalKeys) throw changedError();
        for (i = 0; i < item.keys.length; i++) {
            key = item.keys[i];
            if (!MF.same(MF.readKey(prop, key.index, item.spatial), key.expected, UNCHANGED)) {
                throw changedError();
            }
        }
    }

    // Apply only touches keyframes that are still selected.
    function checkSelected(prop, item) {
        var selected = prop.selectedKeys;
        var i, k, found;
        for (i = 0; i < item.keys.length; i++) {
            found = false;
            for (k = 0; k < selected.length; k++) {
                if (selected[k] === item.keys[i].index) found = true;
            }
            if (!found) throw changedError();
        }
    }

    // Every key of a property, planned or not.
    function readAll(prop, item) {
        var keys = [];
        var i;
        for (i = 1; i <= prop.numKeys; i++) keys.push(MF.readKey(prop, i, item.spatial));
        return keys;
    }

    function interpolationType(name) {
        if (name === "linear") return KeyframeInterpolationType.LINEAR;
        if (name === "hold") return KeyframeInterpolationType.HOLD;
        return KeyframeInterpolationType.BEZIER;
    }

    function easeObjects(list) {
        var result = [];
        var i;
        for (i = 0; i < list.length; i++) {
            // Linear and Hold sides can report an influence the constructor rejects.
            result.push(new KeyframeEase(list[i].speed, Math.min(100, Math.max(0.1, list[i].influence))));
        }
        return result;
    }

    // What both sides of a key should be after writing. A side without new ease keeps its own.
    function target(change) {
        var was = change.expected;
        return {
            inEase: change.inEase || was.inEase,
            outEase: change.outEase || was.outEase,
            inType: change.inEase ? "bezier" : was.inType,
            outType: change.outEase ? "bezier" : was.outType
        };
    }

    function setSides(prop, index, sides) {
        prop.setTemporalEaseAtKey(index, easeObjects(sides.inEase), easeObjects(sides.outEase));
        // Setting ease makes both sides Bezier, so the types are set afterwards.
        prop.setInterpolationTypeAtKey(index, interpolationType(sides.inType), interpolationType(sides.outType));
    }

    function writeKey(prop, change) {
        var index = change.index;
        // Continuity would tie the two sides together and change the side we must keep.
        if (prop.keyTemporalAutoBezier(index)) prop.setTemporalAutoBezierAtKey(index, false);
        if (prop.keyTemporalContinuous(index)) prop.setTemporalContinuousAtKey(index, false);
        setSides(prop, index, target(change));
    }

    // True when the key has the wanted sides and nothing that must stay fixed has moved.
    function keyIsCorrect(now, change, sides, spatial) {
        var fields = spatial ? FIXED_FIELDS.concat(SPATIAL_FIELDS) : FIXED_FIELDS;
        var i;
        for (i = 0; i < fields.length; i++) {
            if (!MF.same(now[fields[i]], change.expected[fields[i]], UNCHANGED)) return false;
        }
        if (now.inType !== sides.inType || now.outType !== sides.outType) return false;
        // Ease numbers only shape the motion on Bezier sides.
        if (sides.inType === "bezier" && !MF.same(now.inEase, sides.inEase, WRITTEN)) return false;
        if (sides.outType === "bezier" && !MF.same(now.outEase, sides.outEase, WRITTEN)) return false;
        return true;
    }

    // Properties such as Opacity have limits, so an overshoot may stop at the limit.
    function matches(actual, expected, tolerance, prop) {
        if (Math.abs(actual - expected) <= tolerance) return true;
        if (prop.hasMin === true && expected < prop.minValue) {
            return Math.abs(actual - prop.minValue) <= tolerance;
        }
        if (prop.hasMax === true && expected > prop.maxValue) {
            return Math.abs(actual - prop.maxValue) <= tolerance;
        }
        return false;
    }

    function isClose(actual, check, spatial, prop) {
        var sum = 0;
        var i;
        if (spatial) {
            for (i = 0; i < check.value.length; i++) sum += Math.pow(actual[i] - check.value[i], 2);
            return Math.sqrt(sum) <= check.tolerance;
        }
        if (!(check.value instanceof Array)) return matches(actual, check.value, check.tolerance, prop);
        for (i = 0; i < check.value.length; i++) {
            if (!matches(actual[i], check.value[i], check.tolerance[i], prop)) return false;
        }
        return true;
    }

    // True when a key is as it was, including its continuity flags.
    function isOriginal(now, was, spatial) {
        var original = { expected: was, inEase: null, outEase: null };
        return keyIsCorrect(now, original, target(original), spatial) &&
            now.temporalContinuous === was.temporalContinuous &&
            now.temporalAutoBezier === was.temporalAutoBezier;
    }

    function isPlanned(item, index) {
        var i;
        for (i = 0; i < item.keys.length; i++) {
            if (item.keys[i].index === index) return true;
        }
        return false;
    }

    // The motion that must stay the same, as it is before writing.
    function sampleKept(prop, item) {
        var result = [];
        var i;
        for (i = 0; i < item.keep.length; i++) {
            result.push({
                time: item.keep[i].time,
                tolerance: item.keep[i].tolerance,
                value: prop.valueAtTime(item.keep[i].time, true)
            });
        }
        return result;
    }

    function checkMotion(prop, item, checks, problem) {
        var i;
        for (i = 0; i < checks.length; i++) {
            if (!isClose(prop.valueAtTime(checks[i].time, true), checks[i], item.spatial, prop)) {
                throw new Error(problem + " at " + (Math.round(checks[i].time * 1000) / 1000) +
                    " s on " + item.label);
            }
        }
    }

    // Reads the result back: the keys, and the motion between them.
    function verify(prop, item, originals, kept) {
        var i, change;
        if (prop.numKeys !== item.totalKeys) throw new Error("The number of keyframes changed on " + item.label);
        for (i = 1; i <= prop.numKeys; i++) {
            if (!isPlanned(item, i) &&
                    !isOriginal(MF.readKey(prop, i, item.spatial), originals[i - 1], item.spatial)) {
                throw new Error("After Effects also changed keyframe " + i + " on " + item.label);
            }
        }
        for (i = 0; i < item.keys.length; i++) {
            change = item.keys[i];
            if (!keyIsCorrect(MF.readKey(prop, change.index, item.spatial), change, target(change), item.spatial)) {
                throw new Error("After Effects did not store keyframe " + change.index + " as planned on " + item.label);
            }
        }
        checkMotion(prop, item, item.checks, "The motion would not match the curve");
        checkMotion(prop, item, kept, "Motion outside your selection would change");
    }

    function restoreKey(prop, item, change) {
        var was = change.expected;
        var index = change.index;
        if (isOriginal(MF.readKey(prop, index, item.spatial), was, item.spatial)) return;
        writeKey(prop, { index: index, inEase: null, outEase: null, expected: was });
        prop.setTemporalContinuousAtKey(index, was.temporalContinuous);
        prop.setTemporalAutoBezierAtKey(index, was.temporalAutoBezier);
    }

    // Puts back every key that was touched. Returns true only if all keys are as before.
    function restoreAll(comp, items, originals, touched) {
        var i, k, now;
        for (i = touched.length - 1; i >= 0; i--) {
            try {
                restoreKey(findProperty(comp, touched[i].item.address), touched[i].item, touched[i].change);
            } catch (e) {
                // Success is judged below, by what the keyframes are now.
            }
        }
        try {
            for (i = 0; i < items.length; i++) {
                now = readAll(findProperty(comp, items[i].address), items[i]);
                if (now.length !== originals[i].length) return false;
                for (k = 0; k < now.length; k++) {
                    if (!isOriginal(now[k], originals[i][k], items[i].spatial)) return false;
                }
            }
        } catch (e) {
            return false;
        }
        return true;
    }

    MF.commands.applyPlan = function (plan) {
        var comp = activeComp(plan.compositionId);
        var items = plan.properties;
        var touched = [];
        var originals = [];
        var kept = [];
        var i, k, prop;

        // 1. Check everything, and remember every key, before changing anything.
        for (i = 0; i < items.length; i++) {
            prop = findProperty(comp, items[i].address);
            MF.trace("apply: check keys are unchanged");
            checkUnchanged(prop, items[i]);
            MF.trace("apply: check keys are selected");
            checkSelected(prop, items[i]);
            MF.trace("apply: remember all keys");
            originals.push(readAll(prop, items[i]));
            MF.trace("apply: sample motion to keep");
            kept.push(sampleKept(prop, items[i]));
        }

        // 2. Write and verify inside one undo step.
        MF.trace("apply: begin undo step");
        app.beginUndoGroup("MotionFlow: Apply curve");
        try {
            for (i = 0; i < items.length; i++) {
                prop = findProperty(comp, items[i].address);
                for (k = 0; k < items[i].keys.length; k++) {
                    touched.push({ item: items[i], change: items[i].keys[k] });
                    MF.trace("apply: write key " + items[i].keys[k].index);
                    writeKey(prop, items[i].keys[k]);
                }
            }
            for (i = 0; i < items.length; i++) {
                MF.trace("apply: verify the result");
                verify(findProperty(comp, items[i].address), items[i], originals[i], kept[i]);
            }
        } catch (e) {
            MF.trace("apply: failed, restoring (" + String(e.message || e) + ")");
            var restored = restoreAll(comp, items, originals, touched);
            throw MF.error(restored ? "APPLY_FAILED" : "RESTORE_FAILED",
                String(e.message || e).replace(/\.$/, "") + (restored ?
                    ". Nothing was changed." :
                    ". Some keyframes could not be restored: choose Edit > Undo now."));
        } finally {
            MF.trace("apply: end undo step");
            app.endUndoGroup();
        }
        MF.trace("apply: finished");
        return { properties: items.length, keys: touched.length };
    };

    // Values of one property at given times, for comparing a curve with After Effects.
    MF.commands.sampleValues = function (request) {
        var comp = activeComp(request.compositionId);
        var prop = findProperty(comp, request.address);
        var values = [];
        var i;
        checkUnchanged(prop, request);
        for (i = 0; i < request.times.length; i++) values.push(prop.valueAtTime(request.times[i], true));
        return { values: values };
    };
}());
