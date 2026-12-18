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

export function readiness() {
    return {
        status:"not_ready",
        checks:{
            database:"not_configured",
            authentication:"not_implemented",
            publishing:"disabled"
        }
    };
}

export function capabilities() {
    return {
        service:SERVICE.name,
        apiVersion:SERVICE.apiVersion,
        phase:SERVICE.phase,
        timezone:SERVICE.businessTimezone,
        approvalRequired:true,
        publicRegistrationEnabled:false,
        automaticPublishingEnabled:false,
        paidApiUsageEnabled:false,
        dataMigrationEnabled:false,
        liveAnalyticsEnabled:false,
        currentMode:"foundation_read_only",
        platforms:platformCapabilities()
    };
}
