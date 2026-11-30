// ExtendScript (ES3). Reads keyframe data. Never changes the project.
(function () {
    var MF = $.global.MotionFlow;

    var VALUE_TYPES = ["OneD", "TwoD", "ThreeD", "TwoD_SPATIAL", "ThreeD_SPATIAL", "COLOR",
        "CUSTOM_VALUE", "MARKER", "LAYER_INDEX", "MASK_INDEX", "SHAPE", "TEXT_DOCUMENT", "NO_VALUE"];

    MF.valueTypeName = function (type) {
        var i;
        for (i = 0; i < VALUE_TYPES.length; i++) {
            if (PropertyValueType[VALUE_TYPES[i]] === type) return VALUE_TYPES[i];
        }
        return "UNKNOWN";
    };

    // Only these types are read key by key. Others are reported as unsupported.
    MF.isReadableType = function (name) {
        return name === "OneD" || name === "TwoD" || name === "ThreeD" || MF.isSpatialType(name);
    };

    MF.isSpatialType = function (name) {
        return name === "TwoD_SPATIAL" || name === "ThreeD_SPATIAL";
    };

    function interpolationName(type) {
        if (type === KeyframeInterpolationType.LINEAR) return "linear";
        if (type === KeyframeInterpolationType.HOLD) return "hold";
        if (type === KeyframeInterpolationType.BEZIER) return "bezier";
        throw new Error("Unknown interpolation type");
    }

    function easeList(eases) {
        var list = [];
        var i;
        for (i = 0; i < eases.length; i++) {
            list.push({ speed: eases[i].speed, influence: eases[i].influence });
        }
        return list;
    }

    MF.readKey = function (prop, index, spatial) {
        var key = {
            index: index,
            time: prop.keyTime(index),
            value: prop.keyValue(index),
            inType: interpolationName(prop.keyInInterpolationType(index)),
            outType: interpolationName(prop.keyOutInterpolationType(index)),
            inEase: easeList(prop.keyInTemporalEase(index)),
            outEase: easeList(prop.keyOutTemporalEase(index)),
            temporalContinuous: prop.keyTemporalContinuous(index),
            temporalAutoBezier: prop.keyTemporalAutoBezier(index)
        };
        // These methods throw on properties that are not spatial.
        if (spatial) {
            key.roving = prop.keyRoving(index);
            key.inTangent = prop.keyInSpatialTangent(index);
            key.outTangent = prop.keyOutSpatialTangent(index);
            key.spatialContinuous = prop.keySpatialContinuous(index);
            key.spatialAutoBezier = prop.keySpatialAutoBezier(index);
        }
        return key;
    };
}());
