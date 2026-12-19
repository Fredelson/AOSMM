/** Server-generated correlation IDs; untrusted incoming IDs are never copied. */
import { randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";
export function requestContext(logger) {
    return (req,res,next)=>{
        const start = performance.now();
        req.requestId = randomUUID();
        res.setHeader("X-Request-Id",req.requestId);
        res.setHeader("Cache-Control","no-store");
        res.setHeader("Permissions-Policy","camera=(), microphone=(), geolocation=()");
        res.once("finish",()=>logger.info("http_request",{
            requestId:req.requestId,
            method:req.method,
            status:res.statusCode,
            durationMs:Math.round((performance.now()-start)*100)/100
        }));
        next();
    };
}
