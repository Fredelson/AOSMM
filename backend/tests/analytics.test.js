/** Offline analytics contract tests: no provider or database network calls. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createAnalytics,dateRange} from '../src/modules/analytics/service.js';
import {createAnalyticsProvider,emptyMetrics,insight} from '../src/modules/analytics/provider.js';
import {buildReport} from '../src/modules/analytics/report.js';
import {exportCsv,exportXlsx} from '../src/modules/analytics/export.js';
import {createVault} from '../src/modules/social/vault.js';
import {AuthError} from '../src/modules/auth/service.js';
import {startServer} from '../src/http/server.js';
import {readConfig} from '../src/config/environment.js';

const key='ab'.repeat(32),token='diagnostic_token_only',now=new Date('2026-12-19T08:00:00Z');
const A={id:randomUUID(),roles:[{roleId:'ADMINISTRATOR'}],enabled:true,mustChangePassword:false};
const S={id:randomUUID(),roles:[{roleId:'STAFF'}],enabled:true,mustChangePassword:false};
const target=randomUUID(),manual=randomUUID(),unpublished=randomUUID();
const dispatch=(targetId,state='PUBLISHED',platformId='facebook')=>({targetId,state,accountId:'42',externalPostId:'42_100',createdAt:new Date('2026-12-17T00:00:00Z'),queuePlan:{platformId,target:{revision:{title:'=unsafe title',campaign:'Dubai',postId:'post',revisionNumber:2}}}});
const post=(id,at,m,d=dispatch(target))=>({id,targetId:d.targetId,dispatch:d,source:'API',measuredAt:new Date(at),capturedAt:now,...emptyMetrics(),...m});
const filter={source:'API',platform:'all',from:'2026-12-18',to:'2026-12-19'};
test('Dubai calendar range and limits',()=>{
    const r=dateRange('2026-12-19','2026-12-19');assert.equal(r.gte.toISOString(),'2026-12-18T20:00:00.000Z');assert.equal(r.lt.toISOString(),'2026-12-19T20:00:00.000Z');
    for(const [a,b] of [['2026-02-30','2026-03-01'],['2026-12-20','2026-12-19'],['2025-01-01','2026-12-19']])assert.throws(()=>dateRange(a,b),e=>e.status===400);
});
test('latest cumulative measurement, unknown versus observed zero, complete coverage and follower growth',()=>{
    const other=dispatch(manual,'MANUAL_RECORDED','threads');
    const r=buildReport([post('a','2026-12-18T00:00:00Z',{likes:100n}),post('b','2026-12-19T00:00:00Z',{likes:0n,comments:2n,shares:3n,reach:10n}),post('c','2026-12-19T01:00:00Z',{likes:20n},other)],
        [1,2].map((v,i)=>({id:String(v),platformId:'facebook',accountId:'42',source:'API',measuredAt:new Date('2026-12-'+(18+i)+'T00:00:00Z'),capturedAt:now,followers:BigInt(v*10)})));
    assert.equal(r.rows.length,2);assert.equal(r.history.length,3);assert.deepEqual(r.totals.likes,{value:20,available:2,total:2});
    assert.deepEqual(r.totals.comments,{value:null,available:1,total:2});assert.equal(r.rows.find(r=>r.id==='b').rate,50);assert.equal(r.rows.find(r=>r.id==='c').engagement,null);assert.equal(r.followers[0].change,10);
    const over=buildReport([post('d',now,{likes:BigInt(Number.MAX_SAFE_INTEGER)}),post('e',now,{likes:1n},other)],[]);assert.equal(over.totals.likes.value,null);
});
test('provider GET-only requests scope identity, strip credentials from URL, preserve missing counts',async()=>{
    const calls=[];const provider=createAnalyticsProvider(async(u,o)=>{const url=new URL(u);calls.push([url,o]);assert.equal(o.method,'GET');assert.equal(o.headers.Authorization,'Bearer '+token);assert.equal(o.redirect,'error');assert.ok(!url.href.includes(token));
        const body=url.pathname.endsWith('/reactions')?{summary:{total_count:0}}:url.pathname.endsWith('/insights')?{data:[{name:'views',period:'lifetime',values:[{value:5}]},{name:'likes',period:'day',values:[{value:99}]}]}:{id:'42_100',reactions:{summary:{total_count:5}},comments:{summary:{total_count:2}},shares:{count:-1}};
        return Response.json(body);});
    const f=await provider.post('facebook','42','42_100',token);assert.equal(f.likes,0);assert.equal(f.reactions,5);assert.equal(f.comments,2);assert.equal(f.shares,null);
    const t=await provider.post('threads','42','100',token);assert.equal(t.views,5);assert.equal(t.likes,null);assert.equal(t.reach,null);assert.equal(calls.length,3);
    await assert.rejects(provider.post('facebook','42','43_100',token));await assert.rejects(provider.post('instagram','42','100',token));assert.equal(calls.length,3);
    assert.equal(insight({data:[{name:'views',values:[{value:1},{value:2}]}]},'views'),null);
});
test('account provider rejects mismatched identity, errors and nonnumeric counts',async()=>{
    const make=body=>createAnalyticsProvider(async()=>Response.json(body));
    assert.equal(await make({id:'42',followers_count:0}).account('facebook','42',token),0);
    await assert.rejects(make({id:'43',followers_count:12}).account('facebook','42',token));
    await assert.rejects(make({error:{message:'secret'}}).account('facebook','42',token));
    assert.equal(await make({id:'42',followers_count:'12'}).account('facebook','42',token),null);
});
test('spreadsheet export is genuine XLSX and CSV blocks formula injection',()=>{
    const r={...filter,...buildReport([post('a',now,{likes:0n})],[])};
    const csv=exportCsv(r);assert.ok(csv.includes('"\'=unsafe title"'));assert.ok(csv.includes('"0"'));
    const x=exportXlsx(r);assert.equal(x.readUInt32LE(0),0x04034b50);assert.ok(x.includes(Buffer.from('xl/worksheets/sheet5.xml')));assert.ok(x.includes(Buffer.from('t="inlineStr"')));assert.ok(!x.includes(Buffer.from('<f>')));
});
function memory(){
    const posts=[],accounts=[],audits=[],ds=[dispatch(target),dispatch(manual,'MANUAL_RECORDED','x'),dispatch(unpublished,'ARMED')],c={id:'global',enabled:false,version:1,actorId:null,cursor:null,runId:null,leaseUntil:null,nextRunAt:null};
    const connection={platformId:'facebook',status:'VERIFIED',version:1,externalAccountId:'42',encryptedToken:createVault(key).seal('facebook','42',token)};
    const match=(r,w)=>Object.entries(w).every(([k,v])=>v instanceof Date?+r[k]===+v:v&&typeof v==='object'?('in'in v?v.in.includes(r[k]):'gte'in v?+r[k]>=+v.gte&&(!v.lt||+r[k]<+v.lt):'gt'in v?r[k]>v.gt:match(r[k]||{},v)):r[k]===v);
    function store(list,isPost){return {findFirst:async({where})=>list.find(r=>match(r,where)),create:async({data})=>{const row={...data,capturedAt:now,...(isPost?{dispatch:ds.find(d=>d.targetId===data.targetId)}:{})};list.push(row);return row;},findMany:async({where,take})=>list.filter(r=>match(r,where)).slice(0,take)};}
    const db={analyticsPostSnapshot:store(posts,true),analyticsAccountSnapshot:store(accounts,false),auditEvent:{create:async({data})=>audits.push(data)},user:{findUnique:async({where})=>where.id===A.id?A:S},analyticsControl:{findUnique:async()=>({...c}),updateMany:async({where,data})=>{if(!match(c,where))return {count:0};for(const [k,v] of Object.entries(data))c[k]=v?.increment?c[k]+v.increment:v;return {count:1};}},publicationDispatch:{findUnique:async({where})=>ds.find(r=>match(r,where)),findMany:async({where,take})=>ds.filter(r=>match(r,where)).sort((a,b)=>a.targetId.localeCompare(b.targetId)).slice(0,take)},socialConnection:{findMany:async()=>[{...connection}],findUnique:async()=>({...connection})}};
    db.$transaction=fn=>fn(db);
    const auth={current:async claims=>claims.user,authenticate:async value=>{if(value===token)return {user:A};if(value==='staff_token_only_test')return {user:S};throw new AuthError(401,'AUTH_REQUIRED','Sign in');}};
    return {db,auth,posts,accounts,audits,connection,c};
}
test('manual records require administrator and publication receipt; duplicate, zero and source separation',async()=>{
    const m=memory(),a=createAnalytics(m.db,m.auth,key,{clock:()=>now}),claim={user:A},input={targetId:target,measuredAt:now.toISOString(),metrics:{likes:0,comments:1}};
    await assert.rejects(a.addPost({user:S},input),e=>e.status===403);
    await assert.rejects(a.addPost(claim,{...input,targetId:unpublished}),e=>e.status===404);
    await assert.rejects(a.addPost(claim,{...input,measuredAt:'2026-12-20T00:00:00Z'}),e=>e.status===400);
    await a.addPost(claim,input);await assert.rejects(a.addPost(claim,input),e=>e.status===409);
    await a.addAccount(claim,{platformId:'facebook',accountId:'@MY_PAGE',measuredAt:now.toISOString(),followers:0});
    assert.equal((await a.report(claim,filter)).rows.length,0);
    const r=await a.report(claim,{...filter,source:'MANUAL'});assert.equal(r.rows[0].metrics.likes,0);assert.equal(r.rows[0].metrics.reach,null);assert.equal(r.followers[0].accountId,'my_page');assert.equal(r.followers[0].current,0);assert.equal(m.audits.length,2);
});
test('default opt-out; explicit bounded sync and connection version race',async()=>{
    const m=memory();let calls=0;
    const service=createAnalytics(m.db,m.auth,key,{clock:()=>now,verify:async()=>({externalAccountId:'42'}),provider:{account:async()=>{calls++;return 42;},post:async()=>{calls++;return {...emptyMetrics(),likes:0};}}});
    assert.equal(await service.tick(),null);assert.equal(calls,0);
    const r=await service.sync({user:A});assert.equal(r.saved,2);assert.equal(calls,2);assert.equal(m.posts[0].source,'API');assert.equal(m.posts[0].targetId,target);
    assert.equal((await service.sync({user:A})).saved,0);assert.equal(calls,2);
    const n=memory(),racing=createAnalytics(n.db,n.auth,key,{clock:()=>now,verify:async()=>({externalAccountId:'42'}),provider:{account:async()=>{n.connection.version++;return 3;},post:async()=>{throw Error('stale account should never read');}}});
    await racing.setEnabled({user:A},{enabled:true,version:1});assert.equal((await racing.tick()).saved,0);assert.equal(n.accounts.length,0);assert.equal(n.posts.length,0);
});
test('actual HTTP admin routes validate CSRF, values, source and export',async()=>{
    const m=memory(),a=createAnalytics(m.db,m.auth,key,{clock:()=>now});const cfg=readConfig({AOSMM_LOG_LEVEL:'silent'}),r=await startServer({config:cfg,port:0,auth:m.auth,analytics:a});
    const q=new URLSearchParams({...filter,source:'MANUAL'}).toString(),request=(path,{method='GET',body,who=token,csrf=true}={})=>fetch(r.url+'/api/v1/analytics'+path,{method,headers:{...(who?{Authorization:'Bearer '+who}:{}),Origin:cfg.origins[0],...(csrf?{'X-AOSMM-Request':'1'}:{}),'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
    try{
        assert.equal((await request('/report?'+q,{who:null})).status,401);assert.equal((await request('/report?'+q,{who:'staff_token_only_test'})).status,403);
        const input={targetId:target,measuredAt:now.toISOString(),metrics:{likes:0}};
        assert.equal((await request('/post',{method:'POST',body:input,csrf:false})).status,403);
        assert.equal((await request('/post',{method:'POST',body:{...input,source:'API'}})).status,400);
        assert.equal((await request('/post',{method:'POST',body:{...input,metrics:{likes:-1}}})).status,400);
        assert.equal((await request('/post',{method:'POST',body:input})).status,201);
        const report=await (await request('/report?'+q)).json();assert.equal(report.data.rows[0].metrics.likes,0);
        const file=await request('/export?'+q+'&format=xlsx');assert.equal(file.status,200);assert.match(file.headers.get('content-type'),/spreadsheetml/);assert.equal(Buffer.from(await file.arrayBuffer()).readUInt32LE(0),0x04034b50);
    }finally{await r.stop();}
});
test('analytics migration is additive with append-only runtime grants',()=>{
    const migration=readFileSync(new URL('../prisma/migrations/20261219_000007_analytics/migration.sql',import.meta.url),'utf8'),grants=readFileSync(new URL('../prisma/step23-permissions.sql',import.meta.url),'utf8');
    assert.equal((migration.match(/CREATE TABLE/g)||[]).length,3);assert.doesNotMatch(migration,/DROP TABLE|TRUNCATE TABLE|DELETE FROM/i);assert.match(grants,/DENY UPDATE, DELETE ON OBJECT::dbo.\[AnalyticsPostSnapshot\]/);assert.match(grants,/DENY UPDATE, DELETE ON OBJECT::dbo.\[AnalyticsAccountSnapshot\]/);
});
