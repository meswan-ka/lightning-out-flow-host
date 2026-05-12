({
    init : function (component) {
        var flow = component.find("flowData");
        var flowName = component.get("v.flowApiName");
        if (flowName) {
            flow.startFlow(flowName);
        }
    },

    handleStatusChange : function (component, event) {
        if (event.getParam("status") === "FINISHED" || event.getParam("status") === "FINISHED_SCREEN") {
            // Flow completed — optionally restart or show a message
        }
    }
})
