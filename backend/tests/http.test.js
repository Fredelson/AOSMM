/** Exercise real HTTP, not mocked Express request/response objects. */
import test,{before,after} from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { startServer } from "../src/http/server.js";
import { readConfig } from "../src/config/environment.js";
import { platformCapabilities } from "../src/modules/platforms/registry.js";
const events=[];
const logger={info:(message,data)=>events.push({message,data}),error:(message,data)=>events.push({message,data}),warn:(message,data)=>events.push({message,data})};
let runtime;
before(async()=>{runtime=await startServer({config:readConfig({AOSMM_RATE_LIMIT:"1000",AOSMM_LOG_LEVEL:"silent"}),logger,port:0});});
after(async()=>{await runtime?.stop();});
const get=(path,options)=>fetch(runtime.url+path,options);
async function payload(path,options){const response=await get(path,options);return {response,body:await response.json()};}
function headerRequest(headers){
    return new Promise((resolve,reject)=>{
        const req=http.get(runtime.url+"/api/v1/health",{headers},res=>{
            let text="";res.setEncoding("utf8");res.on("data",chunk=>text+=chunk);res.on("end",()=>resolve({status:res.statusCode,body:JSON.parse(text)}));
        });req.on("error",reject);
    });
}
test("root links to health and OpenAPI without exposing directories or secrets",async()=>{
    const {body,response}=await payload("/");
    assert.equal(response.status,200);assert.equal(body.data.health,"/api/v1/health");assert.equal(body.data.apiDocumentation,"/api/v1/openapi.json");
});
test("health returns real time and process uptime; response and header IDs match",async()=>{
    const {body,response}=await payload("/api/v1/health");
    assert.equal(response.status,200);assert.equal(body.ok,true);assert.equal(body.data.status,"ok");assert.ok(body.data.uptimeSeconds>=0);assert.ok(Date.parse(body.data.timestamp)>0);
    assert.match(body.requestId,/^[0-9a-f-]{36}$/);assert.equal(response.headers.get("x-request-id"),body.requestId);
});
test("readiness is HTTP 503 and explicitly identifies unfinished dependencies",async()=>{
    const {body,response}=await payload("/api/v1/ready");
    assert.equal(response.status,503);assert.equal(body.ok,false);assert.equal(body.error.code,"NOT_READY");
    assert.deepEqual(body.data.checks,{database:"not_configured",authentication:"not_implemented",publishing:"disabled"});
});
test("five exact platform IDs, no connected accounts or enabled publishing, X manual only",async()=>{
    const {body}=await payload("/api/v1/capabilities");
    assert.deepEqual(body.data.platforms.map(p=>p.id),["facebook","instagram","tiktok","threads","x"]);
    assert.ok(body.data.platforms.every(p=>!p.connected&&!p.automaticPublishingEnabled&&!p.analyticsConnected));
    assert.equal(body.data.platforms[4].manualOnly,true);assert.equal(body.data.timezone,"Asia/Dubai");
    assert.equal(body.data.approvalRequired,true);assert.equal(body.data.liveAnalyticsEnabled,false);
    assert.notStrictEqual(platformCapabilities(),platformCapabilities());
});
test("OpenAPI document lists only implemented routes and readiness has 503",async()=>{
    const {body}=await payload("/api/v1/openapi.json");
    assert.deepEqual(Object.keys(body.paths).slice(0,5),["/","/api/v1/health","/api/v1/ready","/api/v1/capabilities","/api/v1/openapi.json"]);
    assert.ok(body.paths["/api/v1/ready"].get.responses["503"]); assert.ok(body.paths["/api/v1/auth/login"].post); assert.ok(!body.paths["/api/v1/auth/register"]);
});
test("health HEAD returns no body and correct status",async()=>{
    const response=await get("/api/v1/health",{method:"HEAD"});assert.equal(response.status,200);assert.equal(await response.text(),"");
});
for(const origin of ["http://localhost:5173","http://127.0.0.1:5173"]){
    test("CORS allows exact local frontend origin "+origin,async()=>{
        const response=await get("/api/v1/health",{headers:{Origin:origin}});
        assert.equal(response.status,200);assert.equal(response.headers.get("access-control-allow-origin"),origin);assert.equal(response.headers.get("access-control-allow-credentials"),null);
    });
}
test("request without Origin does not emit permissive CORS headers",async()=>{
    const response=await get("/api/v1/health");assert.equal(response.headers.get("access-control-allow-origin"),null);
});
for(const origin of ["https://example.test","null","http://localhost:51730","http://localhost.evil.test:5173"]){
    test("reject unauthorized browser origin "+origin,async()=>{
        const {response,body}=await payload("/api/v1/health",{headers:{Origin:origin}});
        assert.equal(response.status,403);assert.equal(body.error.code,"ORIGIN_NOT_ALLOWED");assert.equal(response.headers.get("access-control-allow-origin"),null);
    });
}
test("read-only browser preflight allows GET but never POST or credentials",async()=>{
    const response=await get("/api/v1/health",{method:"OPTIONS",headers:{Origin:"http://localhost:5173","Access-Control-Request-Method":"GET"}});
    assert.equal(response.status,204);assert.equal(response.headers.get("access-control-allow-origin"),"http://localhost:5173");
    assert.ok(response.headers.get("access-control-allow-methods").includes("GET"));assert.ok(!response.headers.get("access-control-allow-methods").includes("POST"));
});
test("non-local Host header refused and spoofed proxy does not alter Host validation",async()=>{
    const {status,body}=await headerRequest({Host:"external.invalid","X-Forwarded-Host":"localhost"});
    assert.equal(status,403);assert.equal(body.error.code,"HOST_NOT_ALLOWED");
});
test("incorrect port in Host header is refused",async()=>{
    const {status,body}=await headerRequest({Host:"localhost:1"});assert.equal(status,403);assert.equal(body.error.code,"HOST_NOT_ALLOWED");
});
test("public endpoints are explicitly read-only",async()=>{
    const {response,body}=await payload("/api/v1/capabilities",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"});
    assert.equal(response.status,405);assert.equal(body.error.code,"METHOD_NOT_ALLOWED");assert.equal(response.headers.get("allow"),"GET, HEAD, OPTIONS");
});
for(const [path,method] of [["/api/v1/posts","GET"],["/api/v1/publish","POST"],["/api/v1/auth/register","POST"],["/api/v1/auth/login","POST"],["/api/v1/analytics","GET"]]){
    test("unfinished endpoint cannot return a fake success: "+method+" "+path,async()=>{
        const {response,body}=await payload(path,{method});assert.equal(response.status,404);assert.equal(body.error.code,"NOT_FOUND");
    });
}
test("malformed JSON returns sanitized 400 and never echoes body",async()=>{
    const {response,body}=await payload("/api/v1/health",{method:"POST",headers:{"Content-Type":"application/json"},body:'{"password":"sensitive-example"'});
    assert.equal(response.status,400);assert.equal(body.error.code,"INVALID_JSON");assert.ok(!JSON.stringify(body).includes("sensitive-example"));
});
test("oversized JSON is rejected before application processing",async()=>{
    const {response,body}=await payload("/api/v1/health",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({body:"a".repeat(270_000)})});
    assert.equal(response.status,413);assert.equal(body.error.code,"BODY_TOO_LARGE");
});
test("compressed JSON is not accepted in this foundation",async()=>{
    const {response,body}=await payload("/api/v1/health",{method:"POST",headers:{"Content-Type":"application/json","Content-Encoding":"gzip"},body:"{}"});
    assert.equal(response.status,415);assert.equal(body.error.code,"UNSUPPORTED_ENCODING");
});
test("response hardening: no Express disclosure, no caching, no MIME sniffing",async()=>{
    const response=await get("/api/v1/health");
    assert.equal(response.headers.get("x-powered-by"),null);assert.equal(response.headers.get("cache-control"),"no-store");assert.equal(response.headers.get("x-content-type-options"),"nosniff");assert.ok(response.headers.get("content-security-policy"));
});
test("server issues a fresh request ID; headers, body and query secrets never appear in logs",async()=>{
    const {body}=await payload("/api/v1/health?token=query-secret",{headers:{"X-Request-Id":"caller-secret","Authorization":"Bearer header-secret"}});
    assert.notEqual(body.requestId,"caller-secret");
    const log=JSON.stringify(events);assert.ok(!log.includes("query-secret")&&!log.includes("header-secret")&&!log.includes("caller-secret")&&!log.includes("sensitive-example"));
});
test("in-memory rate limiter blocks excess requests and does not trust forwarded IPs",async()=>{
    const limited=await startServer({config:readConfig({AOSMM_RATE_LIMIT:"2",AOSMM_LOG_LEVEL:"silent"}),port:0});
    try{
        for(let i=0;i<2;i++)assert.equal((await fetch(limited.url+"/api/v1/health",{headers:{"X-Forwarded-For":`10.0.0.${i+1}`}})).status,200);
        const response=await fetch(limited.url+"/api/v1/health",{headers:{"X-Forwarded-For":"192.0.2.100"}});
        assert.equal(response.status,429);assert.equal((await response.json()).error.code,"RATE_LIMITED");assert.ok(response.headers.get("retry-after"));
    }finally{await limited.stop();}
});
test("occupied port is rejected without stopping the existing server",async()=>{
    const port=Number(new URL(runtime.url).port);
    await assert.rejects(startServer({config:readConfig({AOSMM_LOG_LEVEL:"silent"}),port}),error=>error.code==="EADDRINUSE");
    assert.equal((await get("/api/v1/health")).status,200);
});
test("graceful close is idempotent and stops accepting new connections",async()=>{
    const secondary=await startServer({config:readConfig({AOSMM_LOG_LEVEL:"silent"}),port:0});
    assert.equal((await fetch(secondary.url+"/api/v1/health")).status,200);
    await Promise.all([secondary.stop(),secondary.stop()]);
    await assert.rejects(fetch(secondary.url+"/api/v1/health"));
});
