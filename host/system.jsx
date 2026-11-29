// ExtendScript (ES3). Application and composition information.
(function () {
    var MF = $.global.MotionFlow;

    MF.commands.getHostInfo = function () {
        var item = app.project ? app.project.activeItem : null;
        var composition = null;
        if (item && item instanceof CompItem) {
            composition = {
                name: item.name,
                width: item.width,
                height: item.height,
                frameRate: item.frameRate,
                selectedLayerCount: item.selectedLayers.length
            };
        }
        return { appVersion: app.version, composition: composition };
    };
}());
