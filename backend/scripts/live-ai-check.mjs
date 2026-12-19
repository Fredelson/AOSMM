/** Real SQL and HTTP boundary check. Model transport is injected; no model
 * downloads, prompts leaving loopback, persistent draft or publication writes. */
import assert from 'node:assert/strict';
import {createDatabase} from '../src/database/client.js';
import {createAuth} from '../src/modules/auth/service.js';
import {createAi} from '../src/modules/ai/service.js';
import {startServer} from '../src/http/server.js';
import {readConfig} from '../src/config/environment.js';
let db,runtime,stage='configuration';
try{
    const chunks=[];for await(const c of process.stdin)chunks.push(c);
    const credentials=JSON.parse(Buffer.concat(chunks).toString('utf8').replace(/^\uFEFF/,''));
    db=createDatabase();assert.equal(await db.status(),'connected');const client=db.prisma;
    stage='SQL least privilege';
    const grant=(await client.$queryRaw`SELECT CAST(HAS_PERMS_BY_NAME('dbo.AiControl','OBJECT','SELECT') AS int) AS canRead, CAST(HAS_PERMS_BY_NAME('dbo.AiControl','OBJECT','UPDATE','enabled','COLUMN') AS int) AS canUpdate, CAST(HAS_PERMS_BY_NAME('dbo.AiControl','OBJECT','INSERT') AS int) AS canInsert, CAST(HAS_PERMS_BY_NAME('dbo.AiControl','OBJECT','DELETE') AS int) AS canDelete, CAST(HAS_PERMS_BY_NAME('dbo.AiControl','OBJECT','UPDATE','id','COLUMN') AS int) AS canRetarget`)[0];
    for(const k of ['canRead','canUpdate'])assert.equal(Number(grant[k]),1);
    for(const k of ['canInsert','canDelete','canRetarget'])assert.equal(Number(grant[k]),0);
    console.log('PASS: real SQL AI singleton read/update permissions, no insert/delete/retarget');
    stage='protected HTTP and operational status';
    const auth=createAuth(client,process.env.AOSMM_AUTH_KEY),config=readConfig({AOSMM_LOG_LEVEL:'silent'}),model='diagnostic:latest';
    let networkCalls=0;
    const transport=async(path)=>{networkCalls++;return path==='/api/tags'?{models:[{name:model,size:1,digest:'a'.repeat(64)}]}:{done:true,response:'{"caption":"Diagnostic draft"}'};};
    const ai=createAi(client,auth,{call:transport});
    runtime=await startServer({config,port:0,auth,ai,databaseStatus:()=>db.status()});
    let token,cookie;
    async function call(path,body,csrf=true){const r=await fetch(runtime.url+'/api/v1'+path,{method:body?'POST':'GET',headers:{Origin:config.origins[0],...(csrf?{'X-AOSMM-Request':'1'}:{}),...(token?{Authorization:'Bearer '+token}:{}),...(cookie?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,cookie:r.headers.get('set-cookie')?.split(';')[0],data:(await r.json()).data};}
    assert.equal((await call('/ai/status')).status,401);
    const login=await call('/auth/login',{email:credentials.email,password:credentials.password});assert.equal(login.status,200);token=login.data.accessToken;cookie=login.cookie;
    const before=(await call('/ai/status')).data;assert.ok(before);
    const readiness=await call('/ai/operational-status');assert.equal(readiness.status,200);assert.equal(readiness.data.localCoreReady,true);assert.equal(readiness.data.approvalRequired,true);assert.equal(readiness.data.publicDeploymentReady,false);
    assert.equal((await call('/ai/control',{enabled:true,version:before.version,model,url:'http://example.test'})).status,400);
    assert.equal((await call('/ai/control',{enabled:false,version:before.version,model:null},false)).status,403);
    console.log('PASS: protected HTTP, CSRF, strict configuration, honest local readiness');
    stage='rollback-only AI configuration and draft';
    const claims=await auth.authenticate(token),undo='intentional AI rollback';
    const count=await client.auditEvent.count({where:{action:'AI_DRAFT_GENERATED'}});
    try{
        await client.$transaction(async tx=>{
            const probe=createAi({$transaction:fn=>fn(tx)},auth,{call:transport});
            const c=await probe.configure(claims,{enabled:true,version:before.version,model});assert.equal(c.enabled,true);
            const draft=await probe.generate(claims,{instructions:'Diagnostic topic',existing:'',tone:'professional',length:'short',language:'English',mode:'caption',platform:'general',hashtags:false,emojis:false});
            assert.equal(draft.caption,'Diagnostic draft');assert.equal(draft.draftOnly,true);
            throw Error(undo);
        },{isolationLevel:'Serializable',timeout:30000});
        assert.fail('Expected rollback');
    }catch(e){assert.equal(e.message,undo);}
    assert.deepEqual(await ai.status(claims),before);assert.equal(await client.auditEvent.count({where:{action:'AI_DRAFT_GENERATED'}}),count);
    console.log('PASS: real SQL control, draft metadata and rollback; injected model only');
    stage='logout';assert.equal((await call('/auth/logout',{})).status,200);assert.equal((await call('/ai/status')).status,401);assert.equal(networkCalls,3);
    console.log('PASS: logout, no real model or provider call');
    console.log('STEPS 25–27 LIVE SQL/HTTP CHECKS PASSED (4/4). Actual Ollama inference remains optional.');
}catch{console.error('STEPS 25–27 LIVE CHECK FAILED at: '+stage+'. No credentials or SQL details printed.');process.exitCode=1;}
finally{await runtime?.stop();await db?.close();}
