/** Actual HTTP/service boundaries with isolated in-memory DB and injected provider.
 * Actual provider authorization depends on the user's Meta developer app/token. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createVault} from '../src/modules/social/vault.js';
import {createProvider,expectedMatches} from '../src/modules/social/provider.js';
import {createSocial} from '../src/modules/social/service.js';
import {AuthError} from '../src/modules/auth/service.js';
import {startServer} from '../src/http/server.js';
import {readConfig} from '../src/config/environment.js';
const key=randomBytes(32).toString('hex'),token=randomBytes(40).toString('base64url');
const admin={id:randomUUID(),roles:[{roleId:'ADMINISTRATOR'}]},staff={id:randomUUID(),roles:[{roleId:'STAFF'}]};
const auth={async current(c){return c.user;},async authenticate(t){const user=[admin,staff].find(u=>u.id===t);if(!user)throw new AuthError(401,'AUTH_REQUIRED','Sign in');return {user};}};
function memory(){
    let state={rows:['facebook','instagram','threads'].map(platformId=>({platformId,version:1,status:'DISCONNECTED',externalAccountId:null,displayName:null,lastCheckedAt:null,encryptedToken:null,updatedAt:new Date()})),audit:[]};
    const selected=(r,select)=>!r?null:select?Object.fromEntries(Object.keys(select).map(k=>[k,r[k]])):{...r};
    const db={get state(){return state;},async $transaction(fn){const before=structuredClone(state);try{return await fn(db);}catch(e){state=before;throw e;}},
        socialConnection:{findUnique:async({where,select})=>selected(state.rows.find(x=>x.platformId===where.platformId),select),
            findMany:async({select})=>state.rows.map(x=>selected(x,select)),
            updateMany:async({where,data})=>{const r=state.rows.find(x=>x.platformId===where.platformId&&x.version===where.version);if(!r)return {count:0};for(const [k,v] of Object.entries(data))r[k]=v?.increment?r[k]+v.increment:v;return {count:1};}},
        auditEvent:{create:async({data})=>state.audit.push(data)}};
    return db;
}
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json'}});
test('AES-GCM credential envelope is randomized, authenticated, and bound to platform and identity',()=>{
    const vault=createVault(key),one=vault.seal('facebook','42',token),two=vault.seal('facebook','42',token);
    assert.notEqual(one,two);assert.ok(!one.includes(token));assert.equal(vault.open('facebook','42',one),token);
    assert.throws(()=>vault.open('threads','42',one));assert.throws(()=>vault.open('facebook','43',one));
    assert.throws(()=>createVault(randomBytes(32).toString('hex')).open('facebook','42',one));
    const parts=one.split('.');parts[2]=(parts[2][0]==='A'?'B':'A')+parts[2].slice(1);
    assert.throws(()=>vault.open('facebook','42',parts.join('.')));
});
test('provider checks only fixed official HTTPS endpoints, uses bearer header, and denies manual channels',async()=>{
    const calls=[];const verify=createProvider(async(url,opt)=>{
        calls.push({url,opt});
        if(url.includes('graph.facebook.com'))return json({id:'42',name:'Business Page',category:'Travel agency'});
        if(url.includes('graph.instagram.com'))return json({user_id:'43',id:'543',username:'business'});
        return json({id:'44',username:'business'});
    });
    assert.deepEqual(await verify('facebook',token),{externalAccountId:'42',displayName:'Business Page'});
    assert.deepEqual(await verify('instagram',token),{externalAccountId:'43',displayName:'@business'});
    assert.deepEqual(await verify('threads',token),{externalAccountId:'44',displayName:'@business'});
    assert.equal(calls.length,3);
    for(const {url,opt} of calls){assert.equal(new URL(url).protocol,'https:');assert.ok(!url.includes(token));assert.equal(opt.headers.Authorization,'Bearer '+token);assert.equal(opt.method,'GET');assert.equal(opt.redirect,'error');}
    for(const p of ['tiktok','x','https://attacker.example'])await assert.rejects(verify(p,token),e=>e.code==='SOCIAL_INVALID_INPUT');
    assert.equal(calls.length,3);
    assert.equal(expectedMatches('instagram','@Business',{displayName:'@business'}),true);
    assert.equal(expectedMatches('facebook','43',{externalAccountId:'42'}),false);
});
test('Unified Login identity uses exact numeric Instagram node and keeps all legacy platform checks',async()=>{
    const id='17841450000000001',calls=[];
    const verify=createProvider(async(url,opt)=>{
        calls.push({url,opt});
        return json({id,username:'fixture_ig'});
    });
    assert.deepEqual(await verify('instagram',token,id),{externalAccountId:id,displayName:'@fixture_ig'});
    assert.equal(calls[0].url,'https://graph.facebook.com/v27.0/'+id+'?fields=id,username');
    assert.equal(calls[0].opt.headers.Authorization,'Bearer '+token);
    assert.equal(calls[0].opt.method,'GET');
    assert.equal(calls[0].opt.redirect,'error');
    assert.equal(expectedMatches('instagram',id,{externalAccountId:id,displayName:'@fixture_ig'}),true);
    assert.equal(expectedMatches('instagram','44',{externalAccountId:id,displayName:'@fixture_ig'}),false);
    await assert.rejects(verify('instagram',token,'445'),e=>e.code==='SOCIAL_IDENTITY_MISMATCH');
    assert.equal(calls.length,2,'Mismatch must not fall back to a different account');
    await verify('instagram',token,'https://not-meta.invalid/');
    assert.ok(calls[2].url.startsWith('https://graph.instagram.com/'));
});
test('Instagram numeric recheck retains legacy login compatibility without retrying outages',async()=>{
    const calls=[];
    const verify=createProvider(async url=>{
        calls.push(url);
        return url.startsWith('https://graph.facebook.com/')?json({error:{code:190}},400):json({user_id:'43',id:'543',username:'business'});
    });
    assert.deepEqual(await verify('instagram',token,'43'),{externalAccountId:'43',displayName:'@business'});
    assert.equal(calls.length,2);
    await assert.rejects(verify('instagram',token,'44'),e=>e.code==='SOCIAL_IDENTITY_MISMATCH');
    let attempts=0;
    await assert.rejects(createProvider(async()=>{attempts++;throw Error(token);})('instagram',token,'43'),e=>e.code==='SOCIAL_UNAVAILABLE'&&!e.message.includes(token));
    assert.equal(attempts,1);
});
test('Unified Instagram connect and recheck bind exact stored ID without disclosing token or overwriting a different account',async()=>{
    const db=memory(),id='17841450000000001',calls=[];
    let returned=id;
    const verify=createProvider(async(url,opt)=>{
        calls.push(url);
        assert.equal(opt.headers.Authorization,'Bearer '+token);
        return json({id:returned,username:'fixture_ig'});
    });
    const service=createSocial(db,auth,key,{verify}),claims={user:admin};
    const input={version:1,expectedIdentity:id,accessToken:token};
    const result=await service.connect(claims,'instagram',input);
    assert.equal(result.status,'VERIFIED');assert.equal(result.externalAccountId,id);assert.equal(result.publishingPermissionVerified,false);
    assert.ok(!JSON.stringify(result).includes(token));
    assert.equal((await service.recheck(claims,'instagram',2)).status,'VERIFIED');
    assert.deepEqual(calls,[...Array(2)].map(()=> 'https://graph.facebook.com/v27.0/'+id+'?fields=id,username'));
    returned='44';
    await assert.rejects(service.connect(claims,'instagram',{...input,version:3}),e=>e.code==='SOCIAL_IDENTITY_MISMATCH');
    assert.equal(db.state.rows.find(r=>r.platformId==='instagram').externalAccountId,id);
    assert.equal((await service.recheck(claims,'instagram',3)).status,'REAUTH_REQUIRED');
    assert.ok(!JSON.stringify(db.state.audit).includes(token));
});
test('invalid token, personal Facebook identity, oversized and malformed provider responses fail closed',async()=>{
    const invalid=createProvider(async()=>json({error:{code:190,message:token}},400));
    await assert.rejects(invalid('facebook',token),e=>e.code==='SOCIAL_REAUTHORIZE'&&!e.message.includes(token));
    await assert.rejects(createProvider(async()=>json({id:'42',name:'Personal account'}))('facebook',token),e=>e.code==='SOCIAL_REAUTHORIZE');
    await assert.rejects(createProvider(async()=>json({id:9007199254740992,username:'x'}))('threads',token));
    await assert.rejects(createProvider(async()=>new Response('x'.repeat(70000)))('threads',token),e=>e.code==='SOCIAL_UNAVAILABLE');
    await assert.rejects(createProvider(async()=>{throw new Error(token);})('threads',token),e=>e.code==='SOCIAL_UNAVAILABLE'&&!e.message.includes(token));
});
test('connect validates expected identity, versions, encryption, health and local disconnect; no secret returned or audited',async()=>{
    const db=memory();let state='valid',checks=0;
    const verified=async()=>{checks++;if(state==='expired')throw new AuthError(422,'SOCIAL_REAUTHORIZE','Expired');if(state==='offline')throw new AuthError(502,'SOCIAL_UNAVAILABLE','Offline');return {externalAccountId:'42',displayName:'Business Page'};};
    const s=createSocial(db,auth,key,{verify:verified});
    const claims={user:admin},input={version:1,expectedIdentity:'42',accessToken:token};
    await assert.rejects(s.connect({user:staff},'facebook',input),e=>e.status===403);assert.equal(checks,0);
    await assert.rejects(s.connect(claims,'facebook',{...input,expectedIdentity:'43'}),e=>e.code==='SOCIAL_IDENTITY_MISMATCH');
    assert.equal(db.state.rows[0].version,1);
    const result=await s.connect(claims,'facebook',input);assert.equal(result.status,'VERIFIED');assert.equal(result.version,2);assert.equal(result.publishingPermissionVerified,false);
    assert.ok(db.state.rows[0].encryptedToken&&!db.state.rows[0].encryptedToken.includes(token));
    assert.equal(Object.hasOwn(result,'encryptedToken'),false);assert.equal(Object.hasOwn((await s.list(claims)).items[0],'encryptedToken'),false);
    await assert.rejects(s.connect(claims,'facebook',input),e=>e.code==='SOCIAL_STALE');
    state='offline';assert.equal((await s.recheck(claims,'facebook',2)).status,'UNAVAILABLE');
    state='expired';assert.equal((await s.recheck(claims,'facebook',3)).status,'REAUTH_REQUIRED');
    state='valid';assert.equal((await s.recheck(claims,'facebook',4)).status,'VERIFIED');
    const disconnected=await s.disconnect(claims,'facebook',5);assert.equal(disconnected.status,'DISCONNECTED');assert.equal(db.state.rows[0].encryptedToken,null);
    assert.ok(!JSON.stringify(db.state.audit).includes(token));assert.equal((await s.list(claims)).externalPublishingEnabled,false);
});
test('in-flight connection cannot overwrite a newer administrator decision',async()=>{
    const db=memory();let resolve,started;
    const ready=new Promise(r=>started=r);
    const s=createSocial(db,auth,key,{verify:()=>{started();return new Promise(r=>resolve=r);}});
    const pending=s.connect({user:admin},'facebook',{version:1,expectedIdentity:'42',accessToken:token});
    await ready;await s.disconnect({user:admin},'facebook',1);resolve({externalAccountId:'42',displayName:'Business Page'});
    await assert.rejects(pending,e=>e.code==='SOCIAL_STALE');assert.equal(db.state.rows[0].status,'DISCONNECTED');
});
test('HTTP social endpoints are admin-only, CSRF protected, strict and do not expose credential or publish routes',async()=>{
    const db=memory();let checks=0;
    const service=createSocial(db,auth,key,{verify:async()=>{checks++;return {externalAccountId:'42',displayName:'Business Page'};}});
    const config=readConfig({AOSMM_LOG_LEVEL:'silent'});const runtime=await startServer({config,port:0,auth,social:service});
    async function call(path,{user=admin,method='GET',body,csrf=true}={}){
        const r=await fetch(runtime.url+'/api/v1'+path,{method,headers:{Origin:config.origins[0],...(csrf?{'X-AOSMM-Request':'1'}:{}),...(user?{Authorization:'Bearer '+user.id}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
        return {status:r.status,data:await r.json()};
    }
    const body={version:1,expectedIdentity:'42',accessToken:token};
    try{
        assert.equal((await call('/social',{user:null})).status,401);assert.equal((await call('/social',{user:staff})).status,403);
        assert.equal((await call('/social/facebook/connect',{method:'POST',body,csrf:false})).status,403);
        assert.equal((await call('/social/facebook/connect',{method:'POST',body:{...body,url:'https://attacker.example'}})).status,400);
        assert.equal((await call('/social/x/connect',{method:'POST',body})).status,400);assert.equal(checks,0);
        const response=await call('/social/facebook/connect',{method:'POST',body});assert.equal(response.status,200);
        assert.ok(!JSON.stringify(response).includes(token));assert.ok(!JSON.stringify(await call('/social')).includes(token));
        assert.equal((await call('/social/facebook/connect',{method:'POST',body})).status,409);
        assert.equal((await call('/publish',{method:'POST',body:{}})).status,404);
        assert.equal((await call('/social/facebook/disconnect',{method:'POST',body:{version:2}})).status,200);
    }finally{await runtime.stop();}
});
test('social migration is additive and grants no publication or slot insertion/deletion',async()=>{
    const sql=await readFile(new URL('../prisma/migrations/20261219_000005_social/migration.sql',import.meta.url),'utf8');
    const grants=await readFile(new URL('../prisma/step21-permissions.sql',import.meta.url),'utf8');
    assert.doesNotMatch(sql,/DROP TABLE|ALTER TABLE|TRUNCATE|DELETE FROM|INSERT INTO \[dbo\]\.\[PublicationJob\]/i);
    assert.match(sql,/SocialConnection_state_ck/);assert.match(sql,/EXEC sys\.sp_executesql/);
    assert.match(grants,/DENY INSERT, DELETE ON OBJECT::dbo\.\[SocialConnection\]/);
    assert.match(grants,/DENY INSERT, UPDATE, DELETE ON OBJECT::dbo\.\[PublicationJob\]/);
});
