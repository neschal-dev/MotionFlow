// ExtendScript (ES3). Entry point: loads host modules and dispatches commands.
(function () {
    var folder = new File($.fileName).parent.fsName;
    var MF = { commands: {} };
    $.global.MotionFlow = MF;

    var modules = ["utils.jsx", "system.jsx", "keyframes.jsx", "selection.jsx", "apply.jsx"];
    var i, file;
    for (i = 0; i < modules.length; i++) {
        file = new File(folder + "/" + modules[i]);
        if (!file.exists) throw new Error("Missing host module: " + modules[i]);
        $.evalFile(file);
    }

    // Always returns a JSON string; never throws to the panel.
    MF.dispatch = function (name, payload) {
        try {
            if (!MF.commands.hasOwnProperty(name)) {
                throw MF.error("UNKNOWN_COMMAND", "Unknown command: " + name);
            }
            return MF.toJson({ ok: true, data: MF.commands[name](payload || {}) });
        } catch (e) {
            return MF.toJson({
                ok: false,
                error: {
                    code: e.code || "HOST_ERROR",
                    message: String(e.message || e) + (e.code ? "" : " (line " + e.line + ")")
                }
            });
        }
    };
}());
