/** Process entry point. Do not log secrets or exception stacks on startup failure. */
import { readConfig } from "./config/environment.js";
import { createLogger } from "./utils/logger.js";
import { createDatabase } from "./database/client.js";
import { createAuth } from "./modules/auth/service.js";
import { createWorkspace } from "./modules/workspace/service.js";
import { createStorage } from "./modules/workspace/storage.js";
import { createAi } from "./modules/ai/service.js";
import { createAutomation } from "./modules/automation/service.js";
import { createAnalytics } from "./modules/analytics/service.js";
import { createExecution } from "./modules/execution/service.js";
import { createSocial } from "./modules/social/service.js";
import { createQueue } from "./modules/queue/service.js";
import { startQueueWorker } from "./modules/queue/worker.js";
import { startServer } from "./http/server.js";

let database,worker,executionWorker,analyticsWorker,automationWorker;
try {
    const config = readConfig();
    const logger = createLogger(config.logLevel);
    database = createDatabase();
    const auth=database.prisma?createAuth(database.prisma,process.env.AOSMM_AUTH_KEY):null;
    const queue=auth?createQueue(database.prisma,auth,{executionEnabled:true}):null;
    const social=auth?createSocial(database.prisma,auth,process.env.AOSMM_AUTH_KEY,{executionEnabled:true}):null;
    const storage=auth?createStorage():null;
    const execution=auth?createExecution(database.prisma,auth,storage,process.env.AOSMM_AUTH_KEY):null;
    const workspace=auth?createWorkspace(database.prisma,auth,storage,queue,execution):null;
    const analytics=auth?createAnalytics(database.prisma,auth,process.env.AOSMM_AUTH_KEY):null;
    const automation=auth?createAutomation(database.prisma,auth,process.env.AOSMM_AUTH_KEY):null;
    const ai=auth?createAi(database.prisma,auth):null;
    const runtime = await startServer({config,logger,databaseStatus:()=>database.status(),auth,workspace,queue,social,execution,analytics,automation,ai});
    if(queue)worker=startQueueWorker(queue,logger);
    if(execution)executionWorker=startQueueWorker(execution,logger);
    if(analytics)analyticsWorker=startQueueWorker(analytics,logger,60_000);
    if(automation)automationWorker=startQueueWorker(automation,logger,10_000);
    let closing = false;
    async function shutdown(signal) {
        if (closing) return;
        closing = true;
        logger.info("shutdown_started",{signal});
        try { await automationWorker?.stop();await analyticsWorker?.stop();await executionWorker?.stop();await worker?.stop();await runtime.stop();await database.close();logger.info("shutdown_complete"); }
        catch { process.exitCode=1;logger.error("shutdown_failed"); }
    }
    process.once("SIGINT",()=>void shutdown("SIGINT"));
    process.once("SIGTERM",()=>void shutdown("SIGTERM"));
    runtime.server.on("error",()=>{
        process.exitCode=1;
        logger.error("server_error");
        void shutdown("server_error");
    });
} catch (error) {
    await automationWorker?.stop().catch(()=>{});
    await analyticsWorker?.stop().catch(()=>{});
    await executionWorker?.stop().catch(()=>{});
    await worker?.stop().catch(()=>{});
    await database?.close().catch(()=>{});
    // Only known config field names / error codes, never underlying connection strings.
    const message = /^Invalid backend configuration: [A-Z_, ]+$/.test(error?.message || "") ? error.message :
        error?.code === "EADDRINUSE" ? "API port already in use. Check AOSMM_PORT and the existing process." : "Backend could not start. Check local configuration and port.";
    console.error(message);
    process.exitCode = 1;
}
