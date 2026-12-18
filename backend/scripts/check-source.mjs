/** This is native JavaScript ESM: build means syntax and module/API contract verification. */
import { readdir,readFile } from "node:fs/promises";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createApp } from "../src/app.js";
import { readConfig } from "../src/config/environment.js";
const root = fileURLToPath(new URL("../",import.meta.url));
async function files(folder){
    const entries = await readdir(folder,{withFileTypes:true});
    const results = [];
    for(const entry of entries){
        const path=join(folder,entry.name);
        if(entry.isDirectory())results.push(...await files(path));
        else if(/\.(js|mjs)$/.test(entry.name))results.push(path);
    }
    return results;
}
const sources = (await Promise.all(["src","scripts","tests"].map(folder=>files(join(root,folder))))).flat();
for(const path of sources){
    const result=spawnSync(process.execPath,["--check",path],{encoding:"utf8"});
    if(result.status!==0)throw new Error("Syntax check failed: "+path+"\n"+result.stderr);
}
const doc=JSON.parse(await readFile(join(root,"docs","openapi.json"),"utf8"));
if(doc.openapi!=="3.1.0"||!doc.paths["/api/v1/health"]||!doc.paths["/api/v1/ready"])throw new Error("Invalid API foundation contract.");
createApp({config:readConfig({AOSMM_LOG_LEVEL:"silent"})});
console.log(`PASS: ${sources.length} JavaScript files checked, API document parsed, Express application imports successfully. No transpilation needed.`);
