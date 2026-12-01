// ExtendScript (ES3). JSON output and structured errors.
(function () {
    var MF = $.global.MotionFlow;

    // Progress notes before slow or risky steps. Does nothing unless a test replaces it.
    MF.trace = function () {};

    // Errors raised on purpose carry a code the panel can act on.
    MF.error = function (code, message) {
        return { code: code, message: message };
    };

    function quote(text) {
        var out = "\"";
        var i, code, c;
        for (i = 0; i < text.length; i++) {
            c = text.charAt(i);
            code = text.charCodeAt(i);
            if (c === "\"" || c === "\\") {
                out += "\\" + c;
            } else if (code < 32 || code === 8232 || code === 8233) {
                out += "\\u" + ("000" + code.toString(16)).slice(-4);
            } else {
                out += c;
            }
        }
        return out + "\"";
    }

    MF.toJson = function (value) {
        var parts = [];
        var i, key;
        if (value === null || value === undefined) return "null";
        if (typeof value === "boolean") return String(value);
        if (typeof value === "number") return isFinite(value) ? String(value) : "null";
        if (typeof value === "string") return quote(value);
        if (value instanceof Array) {
            for (i = 0; i < value.length; i++) parts.push(MF.toJson(value[i]));
            return "[" + parts.join(",") + "]";
        }
        for (key in value) {
            if (value.hasOwnProperty(key)) parts.push(quote(key) + ":" + MF.toJson(value[key]));
        }
        return "{" + parts.join(",") + "}";
    };
}());
