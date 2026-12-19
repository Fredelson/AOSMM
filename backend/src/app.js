/** Express application factory: no listener or external side effect on import. */
import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { readConfig } from "./config/environment.js";
import { SERVICE } from "./config/service.js";
import { createLogger } from "./utils/logger.js";
import { requestContext } from "./http/request-context.js";
import { localAccess } from "./http/local-access.js";
import { success,failure,errorHandler } from "./http/responses.js";
import { authRoutes } from "./modules/auth/routes.js";
import { workspaceRoutes } from "./modules/workspace/routes.js";
import { socialRoutes } from "./modules/social/routes.js";
import { queueRoutes } from "./modules/queue/routes.js";
import { automationRoutes } from "./modules/automation/routes.js";
import { analyticsRoutes } from "./modules/analytics/routes.js";
import { executionRoutes } from "./modules/execution/routes.js";
import { aiRoutes } from "./modules/ai/routes.js";
import { systemRoutes } from "./modules/system/routes.js";

export function createApp({config=readConfig(),logger=createLogger(config.logLevel),databaseStatus=async()=> "not_configured",auth=null,workspace=null,queue=null,social=null,execution=null,analytics=null,automation=null,ai=null}={}) {
    const app = express();
    app.disable("x-powered-by");
    app.set("trust proxy",false);
    app.set("case sensitive routing",true);
    app.set("strict routing",true);
    app.set("etag",false);

    app.use(requestContext(logger));
    // TLS and HTTPS enforcement belong to deployment. Local API uses explicit HTTP.
    app.use(helmet({strictTransportSecurity:false,contentSecurityPolicy:{
        directives:{"default-src":["'none'"],"frame-ancestors":["'none'"],"base-uri":["'none'"],"upgrade-insecure-requests":null}
    }}));
    app.use(...localAccess(config,Boolean(auth)));

    // In-memory, single-process limiter only. No proxy-derived client identity.
    app.use(rateLimit({
        windowMs:60_000,
        limit:config.rateLimit,
        standardHeaders:"draft-7",
        legacyHeaders:false,
        validate:{xForwardedForHeader:false},
        handler:(req,res)=>failure(req,res,429,"RATE_LIMITED","Too many requests. Try again later.")
    }));
    // The only current payload parser is bounded and compression is disabled.
    app.use(express.json({limit:"256kb",strict:true,inflate:false}));

    app.get("/",(req,res)=>success(req,res,{service:SERVICE.name,version:SERVICE.version,health:SERVICE.apiPrefix+"/health",readiness:SERVICE.apiPrefix+"/ready",apiDocumentation:SERVICE.apiPrefix+"/openapi.json"}));
    app.all("/",(req,res)=>{
        res.setHeader("Allow","GET, HEAD, OPTIONS");
        return failure(req,res,405,"METHOD_NOT_ALLOWED","This endpoint is read-only.");
    });
    app.use(SERVICE.apiPrefix,systemRoutes(databaseStatus,Boolean(auth),Boolean(workspace),Boolean(queue),Boolean(social),Boolean(execution),Boolean(analytics),Boolean(automation),Boolean(ai)));
    if(auth)app.use(SERVICE.apiPrefix,authRoutes(auth,config));
    if(auth&&workspace)app.use(SERVICE.apiPrefix+"/workspace",workspaceRoutes(workspace,auth,config));

    if(auth&&queue)app.use(SERVICE.apiPrefix+"/queue",queueRoutes(queue,auth,config,execution));

    if(auth&&social)app.use(SERVICE.apiPrefix+"/social",socialRoutes(social,auth,config));
    if(auth&&execution)app.use(SERVICE.apiPrefix+"/execution",executionRoutes(execution,auth,config));
    if(auth&&analytics)app.use(SERVICE.apiPrefix+"/analytics",analyticsRoutes(analytics,auth,config));
    if(auth&&automation)app.use(SERVICE.apiPrefix+"/automation",automationRoutes(automation,auth,config));
    if(auth&&ai)app.use(SERVICE.apiPrefix+"/ai",aiRoutes(ai,auth,config,databaseStatus));
    // No placeholder mutation endpoints, credential endpoints, or fake successes.
    app.use((req,res)=>failure(req,res,404,"NOT_FOUND","API endpoint not found."));
    app.use(errorHandler(logger));
    return app;
}
