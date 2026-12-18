/** Public endpoints contain only non-sensitive system information. */
import { Router } from "express";
import { readFileSync } from "node:fs";
import { success,failure } from "../../http/responses.js";
import { health,readiness,capabilities } from "./system.js";
const openapi = JSON.parse(readFileSync(new URL("../../../docs/openapi.json",import.meta.url),"utf8"));

export function systemRoutes() {
    const router = Router({caseSensitive:true,strict:true});
    router.get("/health",(req,res)=>success(req,res,health()));
    // Readiness deliberately returns a non-2xx status until dependencies exist.
    router.get("/ready",(req,res)=>res.status(503).json({
        ok:false,error:{code:"NOT_READY",message:"The server is running; database and authentication are not implemented."},
        data:readiness(),requestId:req.requestId
    }));
    router.get("/capabilities",(req,res)=>success(req,res,capabilities()));
    router.get("/openapi.json",(_req,res)=>res.status(200).json(openapi));
    router.all(["/health","/ready","/capabilities","/openapi.json"],(req,res)=>{
        res.setHeader("Allow","GET, HEAD, OPTIONS");
        return failure(req,res,405,"METHOD_NOT_ALLOWED","This endpoint is read-only.");
    });
    return router;
}
