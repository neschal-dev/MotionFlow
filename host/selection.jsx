// ExtendScript (ES3). Finds selected properties and keyframes.
(function () {
    var MF = $.global.MotionFlow;

    // Where the property lives: its layer, and the steps from the layer down to it.
    function locate(prop) {
        var path = [];
        var node = prop;
        while (node.propertyDepth > 0) {
            path.unshift({ matchName: node.matchName, name: node.name, index: node.propertyIndex });
            node = node.parentProperty;
        }
        return {
            layer: {
                id: node.id === undefined ? null : node.id, // not available in old versions
                index: node.index,
                name: node.name,
                stretch: node.stretch === undefined ? null : node.stretch
            },
            path: path
        };
    }

    // One unreadable property is reported; it does not hide the others.
    function describe(prop, selected) {
        var result = { name: prop.name };
        try {
            var place = locate(prop);
            var type = MF.valueTypeName(prop.propertyValueType);
            var indices = [];
            var i;
            for (i = 0; i < selected.length; i++) indices.push(selected[i]);
            indices.sort(function (a, b) { return a - b; });

            result.layer = place.layer;
            result.path = place.path;
            result.valueType = type;
            result.hasExpression = prop.expressionEnabled === true;
            result.dimensionsSeparated = prop.isSeparationLeader === true && prop.dimensionsSeparated === true;
            result.totalKeys = prop.numKeys;
            result.selectedKeys = indices;
            result.keys = [];
            if (MF.isReadableType(type) && !result.dimensionsSeparated) {
                // Some properties, such as checkboxes, only allow Hold keyframes.
                result.bezierAllowed = prop.isInterpolationTypeValid(KeyframeInterpolationType.BEZIER);
                if (prop.hasMin === true) result.min = prop.minValue;
                if (prop.hasMax === true) result.max = prop.maxValue;
                for (i = 0; i < indices.length; i++) {
                    result.keys.push(MF.readKey(prop, indices[i], MF.isSpatialType(type)));
                }
                result.neighbours = neighbourKeys(prop, indices, MF.isSpatialType(type));
            }
        } catch (e) {
            result.readError = String(e.message || e);
        }
        return result;
    }

    // Unselected keyframes next to selected ones. Apply needs them to leave nearby motion as it is.
    function neighbourKeys(prop, selected, spatial) {
        var wanted = {};
        var result = [];
        var i, index;
        for (i = 0; i < selected.length; i++) {
            wanted[selected[i] - 1] = true;
            wanted[selected[i] + 1] = true;
        }
        for (i = 0; i < selected.length; i++) wanted[selected[i]] = false;
        for (index = 1; index <= prop.numKeys; index++) {
            if (wanted[index] === true) result.push(MF.readKey(prop, index, spatial));
        }
        return result;
    }

    MF.commands.readSelection = function () {
        var comp = app.project ? app.project.activeItem : null;
        if (!comp || !(comp instanceof CompItem)) {
            throw MF.error("NO_COMPOSITION",
                "No active composition. Click the composition's timeline, then read again.");
        }
        var selected = comp.selectedProperties;
        var properties = [];
        var withoutKeys = 0;
        var i, prop, keys;
        for (i = 0; i < selected.length; i++) {
            prop = selected[i];
            if (prop.propertyType !== PropertyType.PROPERTY) continue; // skip groups
            try {
                keys = prop.selectedKeys;
            } catch (e) {
                properties.push({ name: prop.name, readError: String(e.message || e) });
                continue;
            }
            if (keys.length === 0) {
                withoutKeys++;
            } else {
                properties.push(describe(prop, keys));
            }
        }
        return {
            composition: { id: comp.id, name: comp.name, frameDuration: comp.frameDuration },
            properties: properties,
            selectedWithoutKeys: withoutKeys
        };
    };
}());
