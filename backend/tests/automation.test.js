/** Notification outbox unit/security/real HTTP tests without n8n or provider calls. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {createAutomation,allowedActions} from '../src/modules/automation/service.js';
import {createWebhook,postLocal,webhookUrl} from '../src/modules/automation/webhook.js';
import {AuthError} from '../src/modules/auth/service.js';
import {startServer} from '../src/http/server.js';
import {readConfig} from '../src/config/environment.js';
const secret='ab'.repeat(32),shared='cd'.repeat(32),adminUser={id:randomUUID(),enabled:true,mustChangePassword:false,roles:[{roleId:'ADMINISTRATOR'}]},staff={id:randomUUID(),enabled:true,mustChangePassword:false,roles:[{roleId:'STAFF'}]},admin={user:adminUser},staffClaims={user:staff};
const origin=new Date('2026-12-19T08:00:00Z'),authToken='test_only_admin_token_123',staffToken='test_only_staff_token_123';
const settings={version:1,enabled:true,key:shared,approvalAlerts:true,publishingAlerts:true,analyticsAlerts:false};
function memory(){
    let now=new Date(origin),user={...adminUser};
    const events=[],jobs=[],c={id:'global',enabled:false,version:1,actorId:null,encryptedKey:null,enabledAt:null,approvalAlerts:true,publishingAlerts:true,analyticsAlerts:false};
    function match(r,w={}){return Object.entries(w).every(([k,v])=>{if(v===null)return r[k]==null;if(v instanceof Date)return +r[k]===+v;if(v&&typeof v==='object'){if('in'in v)return v.in.includes(r[k]);if('lt'in v)return +r[k]<+v.lt;if('gte'in v)return +r[k]>=+v.gte;if('gt'in v)return r[k]>v.gt;return match(r[k]||{},v);}return r[k]===v;});}
    function patch(r,data){for(const [k,v] of Object.entries(data))r[k]=v?.increment?r[k]+v.increment:v;r.updatedAt=now;}
    const withEvent=j=>j?{...j,event:events.find(e=>e.id===j.eventId)}:null;
    const db={automationControl:{findUnique:async()=>({...c}),updateMany:async({where,data})=>{if(!match(c,where))return {count:0};patch(c,data);return {count:1};}},
        user:{findUnique:async()=>({...user})},auditEvent:{create:async({data})=>{const e={id:randomUUID(),createdAt:now,...data};events.push(e);return e;},findMany:async({where,take})=>events.map(e=>({...e,automationJob:jobs.find(j=>j.eventId===e.id)??null})).filter(e=>match(e,where)).slice(0,take)},
        automationJob:{create:async({data})=>{assert.ok(!jobs.some(j=>j.eventId===data.eventId));const j={attempts:0,createdAt:now,updatedAt:now,...data};jobs.push(j);return withEvent(j);},updateMany:async({where,data})=>{const list=jobs.filter(j=>match(j,where));for(const j of list)patch(j,data);return {count:list.length};},findFirst:async({where})=>jobs.map(withEvent).find(j=>match(j,where))??null,findUnique:async({where})=>withEvent(jobs.find(j=>match(j,where))),findMany:async({where,take,cursor,skip})=>jobs.map(withEvent).filter(j=>match(j,where)).slice(cursor?jobs.findIndex(j=>j.eventId===cursor.eventId)+(skip||0):0).slice(0,take),groupBy:async()=>[...new Set(jobs.map(j=>j.state))].map(state=>({state,_count:{_all:jobs.filter(j=>j.state===state).length}}))}};
    // Serialize callbacks in this memory model; physical transactions verified during install.
    let tail=Promise.resolve();db.$transaction=fn=>{const result=tail.then(()=>fn(db));tail=result.catch(()=>{});return result;};
    const auth={current:async claims=>claims.user,authenticate:async token=>{if(token===authToken)return admin;if(token===staffToken)return staffClaims;throw new AuthError(401,'AUTH_REQUIRED','Sign in');}};
    const advance=ms=>{now=new Date(+now+ms);};
    const event=(action,createdAt=now)=>{const e={id:randomUUID(),action,entityType:'Post',entityId:randomUUID(),createdAt,detailsJson:'private caption',actorId:'private actor'};events.push(e);return e;};
    return {db,auth,c,events,jobs,advance,event,clock:()=>now,disableUser:()=>{user={...user,enabled:false};}};
}
const build=(m,deliver=async()=>{})=>createAutomation(m.db,m.auth,secret,{clock:m.clock,deliver});
test('default disabled, admin-only config, encrypted shared key not returned or audited',async()=>{
    const m=memory(),s=build(m);assert.equal(await s.tick(),null);assert.equal((await s.status(admin)).enabled,false);
    await assert.rejects(s.configure(staffClaims,settings),e=>e.status===403);
    await assert.rejects(s.configure(admin,{...settings,key:undefined}),e=>e.status===400);
    const c=await s.configure(admin,settings);assert.equal(c.configured,true);assert.equal(c.version,2);assert.ok(!JSON.stringify(c).includes(shared));assert.notEqual(m.c.encryptedKey,shared);assert.ok(!JSON.stringify(m.events).includes(shared));
    await assert.rejects(s.configure(admin,settings),e=>e.status===409);
});
test('allowlisted new events only, no captions/actor/token payloads; exactly one acknowledged record',async()=>{
    const m=memory(),sent=[],s=build(m,async(e,k)=>{assert.equal(k,shared);sent.push(e);});
    const old=m.event('POST_APPROVE',new Date(+origin-1000));await s.configure(admin,settings);m.advance(100);
    const good=m.event('POST_SUBMIT');m.event('LOGIN_SUCCESS');m.event('ANALYTICS_SYNC_FINISHED');m.event('PUBLICATION_AUTHORIZED');
    assert.equal((await s.tick()).state,'DELIVERED');assert.equal(await s.tick(),null);assert.equal(sent.length,1);
    assert.deepEqual(Object.keys(sent[0]).sort(),['entityId','entityType','eventId','eventType','notificationOnly','occurredAt','schemaVersion'].sort());
    assert.equal(sent[0].eventId,good.id);assert.notEqual(sent[0].eventId,old.id);assert.equal(sent[0].notificationOnly,true);
    assert.equal(m.jobs[0].attempts,1);assert.equal((await s.list(admin,{})).counts.DELIVERED,1);
    assert.ok(!JSON.stringify(sent).includes('private'));
    assert.deepEqual(allowedActions({analyticsAlerts:true}),['ANALYTICS_SYNC_FINISHED']);
});
test('bounded test queue and explicit retry of uncertain acknowledgement with same event ID',async()=>{
    const m=memory(),seen=[],s=build(m,async e=>{seen.push(e.eventId);if(seen.length===1)throw Error('lost response');});
    await s.configure(admin,settings);const j=await s.enqueueTest(admin);
    await assert.rejects(s.enqueueTest(admin),e=>e.status===409);
    assert.equal((await s.tick()).state,'UNCERTAIN');assert.equal(await s.tick(),null);assert.equal(seen.length,1);
    await assert.rejects(s.retry(admin,j.eventId,2),e=>e.status===409);
    await s.retry(admin,j.eventId,1);assert.equal((await s.tick()).state,'DELIVERED');assert.deepEqual(seen,[j.eventId,j.eventId]);
    await assert.rejects(s.retry(admin,j.eventId,2),e=>e.status===409);
});
test('settings change cancels pending; inactive authorizing administrator disables',async()=>{
    const m=memory(),s=build(m,async()=>assert.fail('Unexpected webhook'));
    await s.configure(admin,settings);await s.enqueueTest(admin);
    await s.configure(admin,{...settings,version:2,enabled:false,key:undefined,clearKey:true});assert.equal(m.jobs[0].state,'CANCELLED');assert.equal(await s.tick(),null);assert.equal(m.c.encryptedKey,null);
    await s.configure(admin,{...settings,version:3});await s.enqueueTest(admin);m.disableUser();assert.equal(await s.tick(),null);assert.equal(m.c.enabled,false);assert.equal(m.jobs[1].state,'CANCELLED');
});
test('crash recovery marks stale SENDING uncertain without automatically sending',async()=>{
    const m=memory(),s=build(m,async()=>assert.fail('Do not replay crash'));
    await s.configure(admin,settings);const j=await s.enqueueTest(admin);
    await m.db.automationJob.updateMany({where:{eventId:j.eventId},data:{state:'SENDING',attempts:1}});m.advance(121000);
    assert.equal(await s.tick(),null);assert.equal(m.jobs[0].state,'UNCERTAIN');assert.equal(m.jobs[0].attempts,1);
});
test('concurrent ticks claim and deliver one event only',async()=>{
    const m=memory(),seen=[],s=build(m,async e=>{seen.push(e.eventId);});await s.configure(admin,settings);await s.enqueueTest(admin);
    await Promise.all([s.tick(),s.tick(),s.tick()]);assert.equal(seen.length,1);assert.equal(m.jobs[0].state,'DELIVERED');
});
test('fixed local webhook uses header authentication and exact acknowledgement; rejects redirect and wrong ID',async()=>{
    const e={eventId:randomUUID(),eventType:'AUTOMATION_TEST_REQUESTED'},valid=createWebhook(async(url,o)=>{assert.equal(url,webhookUrl);assert.equal(o.method,'POST');assert.equal(o.headers['X-AOSMM-Webhook-Key'],shared);assert.equal(o.headers['Idempotency-Key'],e.eventId);assert.ok(!o.body.includes(shared));assert.ok(!url.includes(shared));return {status:200,data:{accepted:true,eventId:e.eventId}};});
    await valid(e,shared);await assert.rejects(valid(e,'invalid'));
    for(const result of [{status:302,data:{accepted:true,eventId:e.eventId}},{status:200,data:{accepted:true,eventId:'wrong'}},{status:200,data:{accepted:false,eventId:e.eventId}}])await assert.rejects(createWebhook(async()=>result)(e,shared));
});
test('actual loopback HTTP transport bounds, headers and no redirect following',async()=>{
    let calls=0;
    const server=createServer((req,res)=>{calls++;assert.equal(req.headers['x-aosmm-webhook-key'],shared);if(req.url==='/oversize'){res.end('x'.repeat(9000));return;}if(req.url==='/redirect'){res.statusCode=302;res.setHeader('Location','/success');}res.end(JSON.stringify({accepted:true,eventId:'one'}));});
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const base='http://127.0.0.1:'+server.address().port,opts={headers:{'X-AOSMM-Webhook-Key':shared},body:'{}',signal:AbortSignal.timeout(2000)};
    try{assert.equal((await postLocal(base+'/success',opts)).status,200);assert.equal((await postLocal(base+'/redirect',opts)).status,302);assert.equal(calls,2);await assert.rejects(postLocal(base+'/oversize',opts));}finally{await new Promise(resolve=>server.close(resolve));}
});
test('HTTP admin-only routes enforce CSRF and reject forged URLs/actions, no public webhook',async()=>{
    const m=memory(),s=build(m),config=readConfig({AOSMM_LOG_LEVEL:'silent'}),runtime=await startServer({config,port:0,auth:m.auth,automation:s});
    const request=(path,{method='GET',body,who=authToken,csrf=true}={})=>fetch(runtime.url+'/api/v1'+path,{method,headers:{Origin:config.origins[0],...(who?{Authorization:'Bearer '+who}:{}),...(csrf?{'X-AOSMM-Request':'1'}:{}),'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
    try{
        assert.equal((await request('/automation/control',{who:null})).status,401);assert.equal((await request('/automation/control',{who:staffToken})).status,403);
        assert.equal((await request('/automation/control',{method:'POST',body:settings,csrf:false})).status,403);
        assert.equal((await request('/automation/control',{method:'POST',body:{...settings,url:'https://evil.test'}})).status,400);
        const r=await request('/automation/control',{method:'POST',body:settings});assert.equal(r.status,200);assert.ok(!(await r.text()).includes(shared));
        assert.equal((await request('/automation/test',{method:'POST',body:{action:'PUBLISH'}})).status,400);
        assert.equal((await request('/automation/test',{method:'POST',body:{}})).status,201);
        assert.equal((await request('/automation/jobs')).status,200);
        assert.equal((await request('/webhook/aosmm-events',{method:'POST',body:{}})).status,404);
        assert.equal((await request('/publish',{method:'POST',body:{}})).status,404);
    }finally{await runtime.stop();}
});
test('additive migration and limited SQL grants preserve event identity and publishing restrictions',()=>{
    const migration=readFileSync(new URL('../prisma/migrations/20261219_000008_automation/migration.sql',import.meta.url),'utf8'),grants=readFileSync(new URL('../prisma/step24-permissions.sql',import.meta.url),'utf8');
    assert.equal((migration.match(/CREATE TABLE/g)||[]).length,2);assert.doesNotMatch(migration,/DROP TABLE|TRUNCATE TABLE|DELETE FROM/i);
    assert.match(grants,/DENY DELETE ON OBJECT::dbo.\[AutomationJob\]/);assert.doesNotMatch(grants,/GRANT UPDATE[^;]*\[AutomationJob\][^;]*\[eventId\]/);
});
