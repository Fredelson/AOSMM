/** Foundation services report real process state, and never manufacture readiness. */
import { SERVICE } from "../../config/service.js";
import { platformCapabilities } from "../platforms/registry.js";

export function health() {
    return {
        service:SERVICE.name,
        version:SERVICE.version,
        status:"ok",
        phase:SERVICE.phase,
        uptimeSeconds:Math.floor(process.uptime()),
        timestamp:new Date().toISOString()
    };
}

export function readiness(database = "not_configured",authEnabled=false,executionEnabled=false) {
    return {
        status:"not_ready",
        checks:{
            database,
            authentication:authEnabled?(database==="connected"?"configured":"unavailable"):"not_implemented",
            publishing:executionEnabled?"explicit_authorization_required":"disabled"
        }
    };
}

export function capabilities(authEnabled=false,workspaceEnabled=false,queueEnabled=false,socialEnabled=false,executionEnabled=false,analyticsEnabled=false,automationEnabled=false,aiEnabled=false) {
    return {
        service:SERVICE.name,
        apiVersion:SERVICE.apiVersion,
        phase:SERVICE.phase,
        timezone:SERVICE.businessTimezone,
        approvalRequired:true,
        publicRegistrationEnabled:false,
        automaticPublishingEnabled:false,
        paidApiUsageEnabled:false,
        dataMigrationEnabled:workspaceEnabled,
        schedulingQueueEnabled:queueEnabled,
        socialIdentityVerificationEnabled:socialEnabled,
        publicationExecutionEnabled:executionEnabled,
        liveAnalyticsEnabled:analyticsEnabled,
        analyticsRequiresOptIn:true,
        localAutomationAvailable:automationEnabled,
        automationRequiresOptIn:true,
        localAiAvailable:aiEnabled,
        localAiRequiresOptIn:true,
        currentMode:executionEnabled?"approval_gated_explicit_dispatch":queueEnabled?"approval_gated_planning_queue":workspaceEnabled?"shared_sql_workspace":authEnabled?"authenticated_local_planning":"database_foundation_read_only",
        platforms:platformCapabilities()
    };
}
