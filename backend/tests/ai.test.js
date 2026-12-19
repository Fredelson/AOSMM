/** Security and real loopback Express tests with an injected, deterministic model. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {createAi,generateSchema,controlSchema} from '../src/modules/ai/service.js';
import {validModel,localModels} from '../src/modules/ai/transport.js';
import {AuthError} from '../src/modules/auth/service.js';
import {startServer} from '../src/http/server.js';
import {readConfig} from '../src/config/environment.js';
import {readFileSync} from 'node:fs';
const administrator={id:'admin',roles:[{roleId:'ADMINISTRATOR'}]},staff={id:'staff',roles:[{roleId:'STAFF'}]};
const model='qwen-local:latest',tags={models:[{name:model,digest:'a'.repeat(64),size:100}]};
const input={instructions:'Private draft topic',existing:'',tone:'professional',length:'short',language:'English',mode:'caption',platform:'general',hashtags:true,emojis:false};
function fixture(fn){
    let c={enabled:false,model:null,version:1};const events=[];
    const db={aiControl:{findUnique:async()=>({...c}),updateMany:async({where,data})=>{if(where.version!==c.version)return {count:0};c={...c,...data,version:c.version+1};return {count:1};}},auditEvent:{create:async({data})=>{events.push(data);return data;}}};db.$transaction=f=>f(db);
    const auth={current:async claims=>{if(!claims.user)throw new AuthError(401,'AUTH_REQUIRED','Sign in');return claims.user;},authenticate:async token=>{if(token==='admin_test_token_123456')return {user:administrator};if(token==='staff_test_token_123456')return {user:staff};throw new AuthError(401,'AUTH_REQUIRED','Sign in');}};
    const service=createAi(db,auth,{call:async(p,b)=>p==='/api/tags'?tags:fn?fn(b):{done:true,response:JSON.stringify({caption:'Draft caption'})}});
    return {service,db,auth,events,admin:{user:administrator},staff:{user:staff}};
}
const enable=m=>m.service.configure(m.admin,{enabled:true,version:1,model});
test('local model selection denies URL, cloud aliases and remote metadata',()=>{
    for(const name of ['https://evil.test/m','model:cloud','model-cloud:latest','../path','remote:latest','model'])assert.equal(validModel(name),false);
    assert.deepEqual(localModels({models:[...tags.models,{...tags.models[0],name:'model:cloud'},{...tags.models[0],name:'fake:latest',remote_host:'remote.example'},{...tags.models[0],name:'bad:latest',size:0}]}),[model]);
    assert.throws(()=>localModels({models:null}));
    assert.equal(controlSchema.safeParse({enabled:true,version:1,model,url:'https://evil.test'}).success,false);
    assert.equal(generateSchema.safeParse({...input,token:'secret'}).success,false);
});
test('default disabled, administrator control, optimistic version and draft-only audit metadata',async()=>{
    const m=fixture();await assert.rejects(m.service.generate(m.staff,input),e=>e.code==='AI_DISABLED');
    await assert.rejects(m.service.configure(m.staff,{enabled:true,version:1,model}),e=>e.status===403);
    await enable(m);await assert.rejects(enable(m),e=>e.status===409);
    assert.deepEqual(await m.service.generate(m.staff,input),{caption:'Draft caption',model,draftOnly:true});
    assert.ok(!JSON.stringify(m.events).includes(input.instructions));assert.ok(!JSON.stringify(m.events).includes('Draft caption'));
});
test('single inference, config change during inference invalidates result',async()=>{
    let release,started;const pending=new Promise(r=>{release=r;}),entered=new Promise(r=>{started=r;});
    const m=fixture(async()=>{started();await pending;return {done:true,response:'{"caption":"draft"}'};});
    await enable(m);const inFlight=m.service.generate(m.staff,input);await entered;
    await assert.rejects(m.service.generate(m.admin,input),e=>e.code==='AI_BUSY');
    await m.service.configure(m.admin,{enabled:false,version:2,model:null});release();
    await assert.rejects(inFlight,e=>e.code==='AI_SETTINGS_CHANGED');
    assert.equal(m.events.length,2);
});
test('model response is validated and selected character limits enforced; rate budget bounded',async()=>{
    const m=fixture(()=>({done:true,response:JSON.stringify({caption:'a'.repeat(281)})}));await enable(m);
    for(let i=0;i<6;i++)await assert.rejects(m.service.generate(m.staff,{...input,platform:'x'}),e=>e.code==='AI_OUTPUT_TOO_LONG');
    await assert.rejects(m.service.generate(m.staff,input),e=>e.code==='AI_RATE_LIMITED');
    const bad=fixture(()=>({done:false,response:'secret'}));await enable(bad);await assert.rejects(bad.service.generate(bad.staff,input),e=>e.code==='AI_UNAVAILABLE');
});
test('real HTTP guards, strict fields, no public operational details and no publishing',async()=>{
    const m=fixture(),config=readConfig({AOSMM_LOG_LEVEL:'silent'}),runtime=await startServer({config,port:0,auth:m.auth,ai:m.service,databaseStatus:async()=> 'connected'});
    const call=(path,token,body,csrf=true)=>fetch(runtime.url+'/api/v1'+path,{method:body?'POST':'GET',headers:{Origin:config.origins[0],...(token?{Authorization:'Bearer '+token+'_test_token_123456'}:{}),...(csrf?{'X-AOSMM-Request':'1'}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
    try{
        assert.equal((await call('/ai/status')).status,401);
        assert.equal((await call('/ai/models','staff')).status,403);
        assert.equal((await call('/ai/operational-status','staff')).status,403);
        assert.equal((await call('/ai/control','admin',{enabled:true,version:1,model},false)).status,403);
        assert.equal((await call('/ai/control','admin',{enabled:true,version:1,model,url:'http://evil.test'})).status,400);
        assert.equal((await call('/ai/control','admin',{enabled:true,version:1,model})).status,200);
        const r=await call('/ai/generate','staff',input);assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');assert.match(r.headers.get('permissions-policy'),/camera=\(\)/);
        assert.equal((await r.json()).data.draftOnly,true);
        const status=await (await call('/ai/operational-status','admin')).json();assert.equal(status.data.localCoreReady,true);assert.equal(status.data.publicDeploymentReady,false);assert.equal(status.data.approvalRequired,true);
        assert.equal((await call('/publish','admin',{})).status,404);
    }finally{await runtime.stop();}
});
test('additive AI migration and least-privilege permission script',()=>{
    const sql=readFileSync(new URL('../prisma/migrations/20261219_000009_ai_reliability/migration.sql',import.meta.url),'utf8'),permissions=readFileSync(new URL('../prisma/step27-permissions.sql',import.meta.url),'utf8');
    assert.doesNotMatch(sql,/\b(DROP|TRUNCATE|DELETE)\s+(TABLE|FROM)/i);assert.match(sql,/DEFAULT 0/);assert.match(sql,/AuditEvent_createdAt_idx/);assert.match(permissions,/DENY INSERT, DELETE/);assert.doesNotMatch(permissions,/GRANT.*Publication/);
});
