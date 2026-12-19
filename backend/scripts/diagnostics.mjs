/** Run a real HTTP diagnostic on an ephemeral loopback port, never the user's API port. */
import assert from "node:assert/strict";
import { startServer } from "../src/http/server.js";
import { readConfig } from "../src/config/environment.js";
const runtime=await startServer({config:readConfig({AOSMM_LOG_LEVEL:"silent"}),port:0});
let count=0;
async function check(label,path,status,verify){
    const response=await fetch(runtime.url+path);
    assert.equal(response.status,status);
    verify(await response.json());
    console.log("PASS:",label);
    count++;
}
try{
    await check("Process health","/api/v1/health",200,x=>assert.equal(x.data.status,"ok"));
    await check("Readiness explicitly blocked","/api/v1/ready",503,x=>assert.equal(x.data.status,"not_ready"));
    await check("Five-platform capability policy","/api/v1/capabilities",200,x=>{
        assert.equal(x.data.platforms.length,5);
        assert.equal(x.data.approvalRequired,true);
        assert.equal(x.data.automaticPublishingEnabled,false);
        assert.equal(x.data.paidApiUsageEnabled,false);
    });
    await check("OpenAPI document","/api/v1/openapi.json",200,x=>assert.equal(x.openapi,"3.1.0"));
    const post=await fetch(runtime.url+"/api/v1/posts",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"});
    assert.equal(post.status,404);
    console.log("PASS: no write or publish endpoint");
    count++;
    console.log(`STEP 20 OFFLINE DIAGNOSTICS PASSED (${count}/${count}); authentication boundary diagnostics and live SQL checks run separately.`);
}finally{await runtime.stop();}
