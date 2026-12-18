/** Smoke-test the actual CLI entry point in a separate process. */
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:net";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const cwd=fileURLToPath(new URL("../",import.meta.url));
async function freePort(){
    const probe=createServer();
    await new Promise((resolve,reject)=>{probe.once("error",reject);probe.listen(0,"127.0.0.1",resolve);});
    const port=probe.address().port;
    await new Promise((resolve,reject)=>probe.close(error=>error?reject(error):resolve()));
    return port;
}
test("CLI starts on a separate loopback port and answers real requests",{timeout:15000},async()=>{
    const port=await freePort();
    // Explicit isolated test settings, independent of the normal user server and .env.
    const child=spawn(process.execPath,["src/server.js"],{cwd,env:{...process.env,AOSMM_DB_PASSWORD:"",AOSMM_HOST:"127.0.0.1",AOSMM_PORT:String(port),AOSMM_FRONTEND_ORIGINS:"http://localhost:5173",AOSMM_RATE_LIMIT:"120",AOSMM_LOG_LEVEL:"info",AOSMM_SHUTDOWN_TIMEOUT_MS:"2000"},stdio:["ignore","pipe","pipe"],windowsHide:true});
    let output="";
    child.stdout.on("data",chunk=>output+=chunk.toString());
    child.stderr.on("data",chunk=>output+=chunk.toString());
    const exit=once(child,"exit");
    try{
        for(let attempt=0;attempt<100&&!output.includes('"message":"server_started"');attempt++){
            if(child.exitCode!==null)throw new Error("CLI exited before startup.");
            await delay(50);
        }
        assert.ok(output.includes('"message":"server_started"'),"CLI failed to announce startup");
        const response=await fetch(`http://127.0.0.1:${port}/api/v1/health`);
        assert.equal(response.status,200);assert.equal((await response.json()).data.status,"ok");
    }finally{
        if(child.exitCode===null&&child.signalCode===null)child.kill("SIGTERM");
        const timeout=setTimeout(()=>child.kill("SIGKILL"),4000);timeout.unref();
        try{await exit;}finally{clearTimeout(timeout);}
    }
});
