import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {readFile} from 'node:fs/promises';
import {createExecution} from '../src/modules/execution/service.js';
import {createPublisher,directMode,verifiedPhoto,MAX_PHOTO,UnpublishedContainerError,VideoOutcomeUnknown} from '../src/modules/execution/provider.js';
import {createVault} from '../src/modules/social/vault.js';
import {AuthError} from '../src/modules/auth/service.js';
import {readConfig} from '../src/config/environment.js';
import {startServer} from '../src/http/server.js';

const key='a'.repeat(64),secret='FIXTURE_TOKEN_NOT_REAL_123456',admin={id:randomUUID(),enabled:true,roles:[{roleId:'ADMINISTRATOR'}]},staff={id:randomUUID(),enabled:true,roles:[{roleId:'STAFF'}]},claims={user:admin};
const due=new Date('2026-12-19T08:00:00Z'),later=new Date('2026-12-19T12:00:00Z');
const auth={current:async x=>x.user,authenticate:async token=>{if(token===admin.id)return claims;if(token===staff.id)return {user:staff};throw new AuthError(401,'AUTH_REQUIRED','Sign in');}};
function fixture({platform='facebook',media=[],caption='Approved text',type='post',storage={},cloudinary=null,validateVideo}={}){
    const id=randomUUID(),revisionId=randomUUID(),post={id:randomUUID(),workspaceOwnerId:admin.id,workspaceStatus:'approved',archivedAt:null,revisions:[{id:revisionId}]};
    const state={plan:{targetId:id,revisionId,platformId:platform,state:'DUE',approval:{decision:'APPROVED'},dueAt:due,expiresAt:later,target:{caption,revision:{title:'Approved campaign',caption:'Main caption',contentType:type,workspaceJson:'{}',post,media:media.map(m=>({media:m}))}}},
        control:{paused:false},dispatch:null,connection:{platformId:platform,externalAccountId:'42',displayName:'Fixture business',version:3,status:'VERIFIED',encryptedToken:createVault(key).seal(platform,'42',secret)},actor:structuredClone(admin),audit:[]};
    let chain=Promise.resolve(),failCommit=false;
    const db={queuePlan:{findUnique:async()=>state.plan},queueControl:{findUnique:async()=>state.control},socialConnection:{findUnique:async()=>state.connection},
        user:{findUnique:async()=>state.actor},auditEvent:{create:async({data})=>{state.audit.push(data);}},
        publicationDispatch:{
            findUnique:async()=>state.dispatch?structuredClone(state.dispatch):null,
            findFirst:async()=>null,
            findMany:async()=>state.dispatch?.state==='ARMED'&&state.plan.dueAt<=now?[{targetId:id}]:[],
            create:async({data})=>{if(state.dispatch)throw Error('duplicate');state.dispatch={...data,version:1,updatedAt:now};return structuredClone(state.dispatch);},
            updateMany:async({where,data})=>{if(state.dispatch?.version!==where.version)return {count:0};state.dispatch={...state.dispatch,...data,version:state.dispatch.version+1,updatedAt:now};return {count:1};}
        },
        $transaction(fn){const run=chain.then(async()=>{const before=structuredClone(state);try{const result=await fn(db);if(failCommit){failCommit=false;throw Error('commit failed');}return result;}catch(e){Object.assign(state,before);throw e;}});chain=run.catch(()=>{});return run;}
    };
    let now=new Date('2026-12-19T09:00:00Z'),sent=0,verify=async()=>({externalAccountId:'42'}),send=async args=>{assert.equal(args.caption,caption);assert.equal(args.token,secret);return '42_123';};
    const service=createExecution(db,auth,storage,key,{clock:()=>now,verify:(...a)=>verify(...a),publish:async (...a)=>{sent++;return send(...a);},cloudinary,validateVideo});
    const arm=(version=state.dispatch?.version??0)=>service.arm(claims,id,{version,connectionVersion:state.connection.version,expectedAccountId:'42'});
    return {state,id,service,arm,db,get sent(){return sent;},setTime:v=>now=v,setVerify:v=>verify=v,setSend:v=>send=v,failCommit:()=>{failCommit=true;}};
}
test('official connector uses only fixed hosts, exact captions, bounded response, no URL tokens, no retries',async()=>{
    const calls=[],publisher=createPublisher(async(url,options)=>{calls.push({url,options});return Response.json({id:'42_123',post_id:'42_123'});});
    for(const mode of ['FACEBOOK_TEXT','FACEBOOK_PHOTO','THREADS_TEXT'])assert.equal(await publisher({mode,accountId:'42',token:secret,caption:'Hello & friends',photo:new Blob(['x'],{type:'image/png'})}),'42_123');
    assert.deepEqual(calls.map(x=>x.url),['https://graph.facebook.com/v26.0/42/feed','https://graph.facebook.com/v26.0/42/photos','https://graph.threads.net/v1.0/42/threads']);
    for(const {url,options} of calls){assert.ok(!url.includes(secret));assert.equal(options.redirect,'error');assert.equal(options.method,'POST');assert.equal(options.headers.Authorization,'Bearer '+secret);}
    assert.equal(calls[0].options.body.get('message'),'Hello & friends');assert.equal(calls[1].options.body.get('caption'),'Hello & friends');assert.equal(calls[2].options.body.get('auto_publish_text'),'true');
    let attempts=0;const fail=createPublisher(async()=>{attempts++;throw Error('timeout');});
    await assert.rejects(fail({mode:'FACEBOOK_TEXT',accountId:'42',token:secret,caption:'test'}));assert.equal(attempts,1);
    await assert.rejects(publisher({mode:'FACEBOOK_TEXT',accountId:'42/evil',token:secret,caption:'test'}));
    await assert.rejects(createPublisher(async()=>Response.json({id:'123'}))({mode:'FACEBOOK_PHOTO',accountId:'42',token:secret,caption:'test',photo:new Blob(['x'])}));
    await assert.rejects(createPublisher(async()=>new Response('x'.repeat(70000)))({mode:'THREADS_TEXT',accountId:'42',token:secret,caption:'test'}));
});
test('unsupported or altered media is never silently dropped',async()=>{
    const photo={contentType:'image/png',sizeBytes:4};
    assert.equal(directMode('facebook',{contentType:'post'},[photo],'caption'),'FACEBOOK_PHOTO');
    assert.equal(directMode('facebook',{contentType:'post'},[{...photo,sizeBytes:MAX_PHOTO+1}],'caption'),null);
    assert.equal(directMode('threads',{contentType:'post'},[photo],'caption'),null);
    assert.equal(directMode('instagram',{contentType:'post'},[photo],'caption'),null);
    assert.equal(directMode('facebook',{contentType:'story'},[],'caption'),null);
    const dir=await mkdtemp(join(tmpdir(),'aosmm-execution-'));
    try{const path=join(dir,'file'),bytes=Buffer.from('abcd');await writeFile(path,bytes);
        const storage={open:async()=>({path,size:4})},asset={...photo,sha256:createHash('sha256').update(bytes).digest('hex')};
        assert.equal((await verifiedPhoto(storage,asset)).size,4);await writeFile(path,'abce');await assert.rejects(verifiedPhoto(storage,asset));
    }finally{await rm(dir,{recursive:true,force:true});}
});
test('legacy unarmed approval cannot publish; explicit destination/version authorization, due time and no duplicate across concurrent workers',async()=>{
    const f=fixture();await f.service.tick();assert.equal(f.sent,0);
    await assert.rejects(f.service.arm({user:staff},f.id,{version:0,connectionVersion:3,expectedAccountId:'42'}),e=>e.status===403);
    await assert.rejects(f.service.arm(claims,f.id,{version:0,connectionVersion:2,expectedAccountId:'42'}),e=>e.status===409);
    f.setTime(new Date(+due-1000));const view=await f.arm();assert.equal(view.dispatch.state,'ARMED');assert.ok(!JSON.stringify(view).includes(secret));
    await f.service.tick();assert.equal(f.sent,0);f.setTime(due);
    await Promise.all([f.service.tick(),f.service.tick()]);assert.equal(f.sent,1);assert.equal(f.state.dispatch.state,'PUBLISHED');assert.equal(f.state.dispatch.externalPostId,'42_123');
    await assert.rejects(f.arm(),e=>e.status===409);await f.service.tick();assert.equal(f.sent,1);
    assert.ok(!JSON.stringify(f.state.audit).includes(secret));
});
test('pause, cancellation, stale approvals, expiry, disabled administrator and changed account fail closed',async()=>{
    const f=fixture();await f.arm();f.state.control.paused=true;await f.service.tick();assert.equal(f.sent,0);assert.equal(f.state.dispatch.state,'ARMED');
    f.state.control.paused=false;await f.service.cancel(claims,f.id,1);await f.service.tick();assert.equal(f.sent,0);await f.arm();
    f.state.plan.target.revision.post.workspaceStatus='pendingApproval';await f.service.tick();assert.equal(f.state.dispatch.reason,'APPROVAL_INVALIDATED');assert.equal(f.sent,0);
    for(const [modify,reason] of [[x=>x.setTime(later),'PROMOTION_EXPIRED'],[x=>x.state.actor.enabled=false,'ADMIN_DISABLED'],[x=>x.state.connection.version++,'CONNECTION_CHANGED']]){
        const a=fixture();await a.arm();modify(a);await a.service.tick();assert.equal(a.state.dispatch.state,'BLOCKED');assert.equal(a.state.dispatch.reason,reason);assert.equal(a.sent,0);
    }
});
test('identity check failure before write permits explicit reauthorization; provider failure is uncertain and irreversibly non-retryable',async()=>{
    const f=fixture();await f.arm();f.setVerify(async()=>{throw Error('offline');});await f.service.tick();assert.equal(f.state.dispatch.state,'BLOCKED');assert.equal(f.sent,0);
    f.setVerify(async()=>({externalAccountId:'42'}));await f.arm();f.setSend(async()=>{throw Error(secret);});await f.service.tick();assert.equal(f.state.dispatch.state,'UNCERTAIN');assert.equal(f.sent,1);
    await assert.rejects(f.arm(),e=>e.status===409);await assert.rejects(f.service.manual(claims,f.id,f.state.dispatch.version),e=>e.status===409);
    await f.service.tick();assert.equal(f.sent,1);
});
test('commit failure after external call preserves durable claim, never resends; abandoned SENDING is not picked up',async()=>{
    const f=fixture();await f.arm();f.setSend(async()=>{f.failCommit();return '42_123';});await f.service.tick();
    assert.equal(f.state.dispatch.state,'UNCERTAIN');await f.service.tick();assert.equal(f.sent,1);
    const g=fixture();await g.arm();g.state.dispatch.state='SENDING';await g.service.tick();assert.equal(g.sent,0);await assert.rejects(g.arm());
});
test('manual fallback is exclusive, self-reported receipt distinct from provider verification',async()=>{
    const f=fixture({platform:'instagram'});await assert.rejects(f.arm(),e=>e.status===409);
    const v=await f.service.manual(claims,f.id,0);assert.equal(v.dispatch.state,'MANUAL');assert.equal(v.caption,'Approved text');
    const receipt=await f.service.recordManual(claims,f.id,{version:1,reference:'actual-id'});assert.equal(receipt.dispatch.state,'MANUAL_RECORDED');assert.equal(receipt.dispatch.reason,'ADMIN_REPORTED_NOT_VERIFIED');
    await assert.rejects(f.service.manual(claims,f.id,2),e=>e.status===409);await f.service.tick();assert.equal(f.sent,0);
});
test('real HTTP authorization route protects RBAC, CSRF, exact JSON and no immediate posting',async()=>{
    const f=fixture(),config=readConfig({AOSMM_LOG_LEVEL:'silent'}),runtime=await startServer({config,port:0,auth,execution:f.service});
    const path='/execution/'+f.id,body={version:0,connectionVersion:3,expectedAccountId:'42',confirmation:'AUTHORIZE_PUBLICATION'};
    async function call(suffix='',options={}){const r=await fetch(runtime.url+'/api/v1'+path+suffix,{method:options.body?'POST':'GET',headers:{Origin:config.origins[0],...(options.csrf===false?{}:{'X-AOSMM-Request':'1'}),...(options.token===null?{}:{Authorization:'Bearer '+(options.token||admin.id)}),...(options.body?{'Content-Type':'application/json'}:{})},...(options.body?{body:JSON.stringify(options.body)}:{})});return r.status;}
    try{assert.equal(await call('',{token:null}),401);assert.equal(await call('',{token:staff.id}),403);assert.equal(await call('/authorize',{body,csrf:false}),403);assert.equal(await call('/authorize',{body:{...body,token:secret}}),400);assert.equal(await call('/authorize',{body}),200);assert.equal(f.sent,0);assert.equal(await call('/authorize',{body}),409);assert.equal(await call('/cancel',{body:{version:1}}),200);}
    finally{await runtime.stop();}
});
test('additive migration, trusted approval-bound FK, no deletion or legacy publication grants',async()=>{
    const sql=await readFile(new URL('../prisma/migrations/20261219_000006_execution/migration.sql',import.meta.url),'utf8'),grants=await readFile(new URL('../prisma/step22-permissions.sql',import.meta.url),'utf8');
    assert.match(sql,/PRIMARY KEY CLUSTERED \(\[targetId\]\)/);assert.match(sql,/REFERENCES \[dbo\]\.\[QueuePlan\]/);assert.doesNotMatch(sql,/DROP TABLE|ALTER TABLE|UPDATE \[dbo\]/i);assert.match(grants,/DENY DELETE ON OBJECT::dbo\.\[PublicationDispatch\]/);assert.match(grants,/DENY INSERT, UPDATE, DELETE ON OBJECT::dbo\.\[PublicationJob\]/);
});

test('hosted modes are opt-in, one approved image only and caption lengths are checked',()=>{
    const revision={contentType:'post'},photo={contentType:'image/png',sizeBytes:100};
    assert.equal(directMode('instagram',revision,[photo],'caption',true),'INSTAGRAM_PHOTO');
    assert.equal(directMode('threads',revision,[photo],'caption',true),'THREADS_PHOTO');
    assert.equal(directMode('threads',revision,[photo],'x'.repeat(501),true),null);
    assert.equal(directMode('instagram',revision,[photo,photo],'caption',true),null);
    assert.equal(directMode('instagram',revision,[photo],'caption',false),null);
    assert.equal(directMode('tiktok',revision,[photo],'caption',true),null);
});
test('hosted Meta publishing uses correct fixed hosts, waits for FINISHED, and never retries visible post',async()=>{
    const uid='aosmm-'+randomUUID()+'-2',hosted={cloud:'fixture',url:'https://res.cloudinary.com/fixture/image/upload/v1/'+uid+'.jpg'};
    for(const [mode,base,create,publish,state] of [
        ['INSTAGRAM_PHOTO','https://graph.facebook.com/v27.0/','media','media_publish','status_code'],
        ['THREADS_PHOTO','https://graph.threads.net/v1.0/','threads','threads_publish','status']
    ]){
        const calls=[],responses=[{id:'44'},{[state]:'IN_PROGRESS'},{[state]:'FINISHED'},{id:'55'}];
        const pub=createPublisher(async(url,opts)=>{calls.push({url,opts});return Response.json(responses.shift());},async()=>{});
        assert.equal(await pub({mode,accountId:'42',token:secret,caption:'Approved',hosted}),'55');
        assert.deepEqual(calls.map(c=>c.url),[base+'42/'+create,base+'44?fields='+state,base+'44?fields='+state,base+'42/'+publish]);
        assert.equal(calls[0].opts.body.get('image_url'),hosted.url);
        assert.equal(calls[3].opts.body.get('creation_id'),'44');
        for(const c of calls)assert.equal(c.opts.headers.Authorization,'Bearer '+secret);
        let count=0;
        const bad=createPublisher(async()=>{count++;return Response.json(count===1?{id:'44'}:{[state]:'ERROR'});},async()=>{});
        await assert.rejects(bad({mode,accountId:'42',token:secret,caption:'test',hosted}),UnpublishedContainerError);
        assert.equal(count,2);
        count=0;
        const uncertain=createPublisher(async()=>{count++;if(count===3)throw Error('timeout');return Response.json(count===1?{id:'44'}:{[state]:'FINISHED'});},async()=>{});
        await assert.rejects(uncertain({mode,accountId:'42',token:secret,caption:'test',hosted}));
        assert.equal(count,3);
        await assert.rejects(pub({mode,accountId:'42',token:secret,caption:'test',hosted:{...hosted,url:'https://other.example/x'}}),UnpublishedContainerError);
    }
});
test('worker hosts only approved due media, confirms exact identity, then cleans confirmed images without replay',async()=>{
    const dir=await mkdtemp(join(tmpdir(),'aosmm-hosted-')),bytes=Buffer.from('approved image');
    try{
        const path=join(dir,'approved.png');await writeFile(path,bytes);
        const media=[{contentType:'image/png',sizeBytes:bytes.length,workspaceManaged:true,sha256:createHash('sha256').update(bytes).digest('hex')}];
        const storage={open:async()=>({path,size:bytes.length})};
        for(const platform of ['instagram','threads']){
            for(const outcome of ['success','uncertain','notReady','cleanupFailure']){
                let uploads=0,deletes=0;
                const cloudinary={upload:async(photo,id)=>{uploads++;assert.equal(photo.size,bytes.length);return {publicId:id,cloud:'fixture',url:'https://res.cloudinary.com/fixture/image/upload/v1/'+id+'.jpg'};},destroy:async()=>{deletes++;if(outcome==='cleanupFailure')throw Error('delete unavailable');}};
                const f=fixture({platform,media,storage,cloudinary});
                f.setVerify(async(p,t,account)=>{assert.equal(p,platform);assert.equal(t,secret);assert.equal(account,'42');return {externalAccountId:'42'};});
                f.setSend(async args=>{assert.ok(args.hosted);if(outcome==='uncertain')throw Error('uncertain');if(outcome==='notReady')throw new UnpublishedContainerError();return '55';});
                await f.service.tick();assert.equal(uploads,0);
                const approvalId=randomUUID(),revision=f.state.plan.target.revision;
                f.state.plan.approvalId=approvalId;f.state.plan.approval.reviewerId=admin.id;
                const preview=await f.service.approvalPreview(f.db,{id:revision.post.id,revisions:[{...revision,targets:[{id:f.id,platformId:platform,caption:revision.caption}]}]});
                assert.equal(preview[0].availability,'AUTOMATIC');
                await f.service.armApproved(f.db,preview[0],approvalId,admin);
                assert.equal(f.state.dispatch.reason,'APPROVAL_AUTHORIZED');
                f.setTime(new Date(+due-1000));await f.service.tick();assert.equal(uploads,0);
                f.setTime(due);await f.service.tick();
                assert.equal(f.state.dispatch.state,outcome==='uncertain'?'UNCERTAIN':outcome==='notReady'?'BLOCKED':'PUBLISHED');
                assert.equal(uploads,1);assert.equal(deletes,outcome==='uncertain'?0:1);
                await f.service.tick();assert.equal(f.sent,1);
            }
        }
    }finally{await rm(dir,{recursive:true,force:true});}
});

test('new Story and Reel targets use one approval, due-time validation, distinct platform outcomes and media cleanup',async()=>{
    const dir=await mkdtemp(join(tmpdir(),'aosmm-story-worker-')),bytes=Buffer.from('approved bytes'),path=join(dir,'media');
    await writeFile(path,bytes);
    try{
        for(const platform of ['facebook','instagram']){
            for(const [type,format,caption] of [['story','image/png',''],['story','video/mp4',''],['reel','video/mp4','Approved Reel']]){
                let uploads=0,deleted=0,validations=0,expectedMode;
                const media=[{contentType:format,sizeBytes:bytes.length,workspaceManaged:true,sha256:createHash('sha256').update(bytes).digest('hex')}];
                const cloudinary=platform==='instagram'?{
                    upload:async(blob,id,mode)=>{uploads++;assert.equal(mode,expectedMode);assert.equal(blob.size,bytes.length);return {publicId:id,resourceType:format==='video/mp4'?'video':'image'};},
                    destroy:async(_id,resource)=>{deleted++;assert.equal(resource,format==='video/mp4'?'video':'image');}
                }:null;
                const f=fixture({platform,type,caption,media,cloudinary,storage:{open:async()=>({path,size:bytes.length})},
                    validateVideo:async()=>{validations++;return new Blob([bytes],{type:'video/mp4'});}});
                expectedMode=platform.toUpperCase()+'_'+(type==='reel'?'REEL':format==='video/mp4'?'VIDEO_STORY':'PHOTO_STORY');
                f.setSend(async args=>{assert.equal(args.mode,expectedMode);assert.equal(args.caption,caption);assert.equal(args.photo.size,bytes.length);return '42_321';});
                await f.service.tick();assert.equal(f.sent,0);
                const approvalId=randomUUID(),revision=f.state.plan.target.revision;
                f.state.plan.approvalId=approvalId;f.state.plan.approval.reviewerId=admin.id;
                const preview=await f.service.approvalPreview(f.db,{id:revision.post.id,revisions:[{...revision,targets:[{id:f.id,platformId:platform,caption}]}]});
                assert.equal(preview[0].availability,'AUTOMATIC');assert.equal(preview[0].mode,expectedMode);
                await f.service.armApproved(f.db,preview[0],approvalId,admin);
                f.setTime(new Date(+due-1000));await f.service.tick();assert.equal(f.sent,0);assert.equal(uploads,0);assert.equal(validations,0);
                f.setTime(due);await f.service.tick();await f.service.tick();
                assert.equal(f.sent,1);assert.equal(f.state.dispatch.state,'PUBLISHED');
                assert.equal(validations,format==='video/mp4'?1:0);
                assert.equal(uploads,platform==='instagram'?1:0);assert.equal(deleted,uploads);
            }
        }
    }finally{await rm(dir,{recursive:true,force:true});}
});
test('video verification failure blocks before any provider write; pending accepted Facebook video preserves reference and is never replayed',async()=>{
    const media=[{contentType:'video/mp4',workspaceManaged:true,sizeBytes:5}];
    const f=fixture({platform:'facebook',type:'reel',media,validateVideo:async()=>{throw Error('FFprobe baseline not supported');}});
    await f.arm();await f.service.tick();assert.equal(f.state.dispatch.state,'BLOCKED');assert.equal(f.state.dispatch.reason,'VIDEO_VALIDATION_FAILED');assert.equal(f.sent,0);
    const g=fixture({platform:'facebook',type:'reel',media,validateVideo:async()=>new Blob(['video'],{type:'video/mp4'})});
    g.setSend(async()=>{throw new VideoOutcomeUnknown('123');});
    await g.arm();await g.service.tick();await g.service.tick();
    assert.equal(g.state.dispatch.state,'UNCERTAIN');assert.equal(g.state.dispatch.externalPostId,'123');assert.equal(g.sent,1);
    await assert.rejects(g.arm());
});
