/** Environment configuration, policy and boundary tests. */
import test from "node:test";
import assert from "node:assert/strict";
import { readConfig } from "../src/config/environment.js";
import { capabilities } from "../src/modules/system/system.js";
import { startServer } from "../src/http/server.js";

test("default API port and both existing Vite origins match the local project",()=>{
    const c=readConfig({});
    assert.equal(c.host,"127.0.0.1");assert.equal(c.port,4000);
    assert.deepEqual(c.origins,["http://localhost:5173","http://127.0.0.1:5173"]);
    assert.ok(Object.isFrozen(c.origins));
});
test("validated overrides are numeric and origins are deduplicated",()=>{
    const c=readConfig({AOSMM_PORT:"4001",AOSMM_RATE_LIMIT:"3",AOSMM_FRONTEND_ORIGINS:"http://localhost:5173, http://localhost:5173",AOSMM_LOG_LEVEL:"silent"});
    assert.equal(c.port,4001);assert.equal(c.rateLimit,3);assert.deepEqual(c.origins,["http://localhost:5173"]);
});
for(const [key,value] of [
    ["AOSMM_HOST","0.0.0.0"],["AOSMM_HOST","::"],
    ["AOSMM_PORT","0"],["AOSMM_PORT","65536"],["AOSMM_PORT","4e3"],
    ["AOSMM_FRONTEND_ORIGINS","*"],["AOSMM_FRONTEND_ORIGINS","https://remote.example:5173"],
    ["AOSMM_FRONTEND_ORIGINS","http://localhost:5173/"],["AOSMM_FRONTEND_ORIGINS","http://localhost:5173, null"],
    ["AOSMM_RATE_LIMIT","0"],["AOSMM_SHUTDOWN_TIMEOUT_MS","999"],["AOSMM_LOG_LEVEL","private-value"]
]){
    test("reject invalid "+key+" ("+value+")",()=>assert.throws(()=>readConfig({[key]:value}),e=>e.message.includes(key)&&!e.message.includes("private-value")));
}
test("unknown environment keys cannot enable publishing, registration or paid API usage",()=>{
    readConfig({AOSMM_PUBLISHING_ENABLED:"true",AOSMM_ALLOW_PAID_API:"true",AOSMM_REGISTRATION_ENABLED:"true"});
    const c=capabilities();
    assert.equal(c.approvalRequired,true);assert.equal(c.publicRegistrationEnabled,false);assert.equal(c.automaticPublishingEnabled,false);assert.equal(c.paidApiUsageEnabled,false);
});
test("factory also refuses a non-loopback host even if config validation is bypassed",async()=>{
    await assert.rejects(startServer({config:{...readConfig({}),host:"0.0.0.0"},port:0}),/loopback/);
});
