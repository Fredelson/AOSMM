/** Offline HTTP integration against the real workspace service and a transaction-contract test double.
 * SQL-specific constraints and privileges are independently checked by the installer on the real database.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm,readFile,mkdir,symlink,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,win32} from 'node:path';
import {createStorage,prepareStorageDirectory,uploadMetadata,MAX_IMAGE} from '../src/modules/workspace/storage.js';
import {createWorkspace,publicationDisplayStatus} from '../src/modules/workspace/service.js';
import {createExecution} from '../src/modules/execution/service.js';
import {createQueue} from '../src/modules/queue/service.js';
import {createVault} from '../src/modules/social/vault.js';
import {fields,parse,validateContent,scheduleInstant} from '../src/modules/workspace/validation.js';
import {AuthError} from '../src/modules/auth/service.js';
import {startServer} from '../src/http/server.js';
import {readConfig} from '../src/config/environment.js';
const admin={id:randomUUID(),roles:[{roleId:'ADMINISTRATOR'}]},staff={id:randomUUID(),roles:[{roleId:'STAFF'}]},other={id:randomUUID(),roles:[{roleId:'STAFF'}]};
const actors=[admin,staff,other],token=u=>'token-'+u.id;
const auth={async authenticate(t){const user=actors.find(u=>token(u)===t);if(!user)throw new AuthError(401,'AUTH_REQUIRED','Sign in');return {user};},current:async claims=>claims.user};
const base={contentType:'post',title:'Workspace test',caption:'Caption',campaign:'',expiresOn:'',platformCaptions:{},mediaIds:[],platforms:['facebook'],scheduleMode:'afterApproval',scheduleDate:'',scheduleTime:'',timezone:'Asia/Dubai'};
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=','base64');
function fakeDb(){
    let state={posts:[],media:[],revisions:[],targets:[],links:[],decisions:[],audit:[],plans:[],dispatches:[],connections:[],control:{id:'global',paused:false,version:1,scanCursor:null}};
    function create(table,data){const r={createdAt:new Date(),updatedAt:new Date(),archivedAt:null,...data};state[table].push(r);return r;}
    function find(table,where){return state[table].find(r=>Object.entries(where).every(([k,v])=>r[k]===v));}
    function update(table,where,data){const row=find(table,where);if(!row)return null;for(const [k,v] of Object.entries(data))row[k]=v?.increment!==undefined?row[k]+v.increment:v;row.updatedAt=new Date();return row;}
    function rev(r){
        return {...r,media:state.links.filter(l=>l.revisionId===r.id).map(l=>({...l,media:find('media',{id:l.mediaId})})),
            approvals:state.decisions.filter(d=>d.revisionId===r.id).sort((a,b)=>b.decidedAt-a.decidedAt).slice(0,2),
            targets:state.targets.filter(t=>t.revisionId===r.id).map(t=>({...t,queuePlans:t.queuePlans||state.plans.filter(p=>p.targetId===t.id).map(p=>({...p,dispatch:find('dispatches',{targetId:p.targetId})||null}))}))};
    }
    function post(p){return p?{...p,revisions:state.revisions.filter(r=>r.postId===p.id).sort((a,b)=>b.revisionNumber-a.revisionNumber).slice(0,1).map(rev)}:null;}
    const postIdFor=p=>find('revisions',{id:p.revisionId}).postId;
    function plan(p){
        if(!p)return null;
        const r=rev(find('revisions',{id:p.revisionId}));
        return {...p,approval:find('decisions',{id:p.approvalId}),target:{...find('targets',{id:p.targetId}),revision:{...r,post:post(find('posts',{id:r.postId}))}}};
    }
    const many=(table,rows)=>{rows.forEach(x=>create(table,x));return {count:rows.length};};
    const db={
        get state(){return state;},
        async $transaction(fn){const before=structuredClone(state);try{return await fn(db);}catch(e){state=before;throw e;}},
        post:{create:async({data})=>create('posts',data),findUnique:async({where})=>post(find('posts',where)),findMany:async({where})=>state.posts.filter(p=>p.workspaceOwnerId&&!p.archivedAt&&(!where.workspaceStatus||where.workspaceStatus.in.includes(p.workspaceStatus))).map(post),
            updateMany:async({where,data})=>({count:update('posts',where,data)?1:0})},
        postRevision:{create:async({data})=>create('revisions',data)},
        revisionMedia:{createMany:async({data})=>many('links',data),findFirst:async({where})=>state.links.find(l=>l.mediaId===where.mediaId&&!find('posts',{id:find('revisions',{id:l.revisionId}).postId}).archivedAt)},
        postTarget:{createMany:async({data})=>many('targets',data)},
        approvalDecision:{findFirst:async({where})=>find('decisions',where),create:async({data})=>create('decisions',{...data,decidedAt:new Date()})},
        queueControl:{findUnique:async()=>state.control,update:async({data})=>Object.assign(state.control,data)},
        queuePlan:{
            findUnique:async({where})=>plan(find('plans',where)),create:async({data})=>create('plans',data),
            updateMany:async({where,data})=>{
                if(where.targetId)return {count:update('plans',where,data)?1:0};
                const matching=state.plans.filter(p=>postIdFor(p)===where.target.revision.postId&&!where.state.notIn.includes(p.state)&&(!where.revisionId||where.revisionId.not!==p.revisionId));
                matching.forEach(p=>Object.assign(p,data));return {count:matching.length};
            }
        },
        socialConnection:{findUnique:async({where})=>find('connections',where)},
        user:{findUnique:async({where})=>({...actors.find(u=>u.id===where.id),enabled:true,mustChangePassword:false})},
        publicationDispatch:{
            findUnique:async({where})=>find('dispatches',where)||null,
            findFirst:async({where})=>state.dispatches.find(d=>{
                const p=find('plans',{targetId:d.targetId}),q=where.queuePlan;
                return p&&(typeof where.state==='string'?d.state===where.state:where.state.in.includes(d.state))&&(!q.targetId||p.targetId!==q.targetId.not)&&(!q.platformId||p.platformId===q.platformId)&&postIdFor(p)===q.target.revision.postId;
            })||null,
            findMany:async({where})=>state.dispatches.filter(d=>d.state===where.state&&find('plans',{targetId:d.targetId}).dueAt<=where.queuePlan.dueAt.lte),
            create:async({data})=>{if(find('dispatches',{targetId:data.targetId}))throw Error('Duplicate dispatch');return create('dispatches',{...data,version:1});},
            updateMany:async({where,data})=>{
                if(!where.queuePlan)return {count:update('dispatches',where,data)?1:0};
                const rows=state.dispatches.filter(d=>d.state===where.state&&postIdFor(find('plans',{targetId:d.targetId}))===where.queuePlan.target.revision.postId);
                for(const d of rows)update('dispatches',{targetId:d.targetId},data);return {count:rows.length};
            }
        },
        auditEvent:{create:async({data})=>create('audit',data)},
        mediaAsset:{create:async({data})=>create('media',data),findUnique:async({where})=>find('media',where),
            findMany:async({where})=>state.media.filter(m=>m.workspaceManaged&&!m.archivedAt&&(!where.id?.in||where.id.in.includes(m.id))),
            update:async({where,data})=>update('media',where,data),updateMany:async({where,data})=>({count:update('media',where,data)?1:0})}
    };return db;
}
test('workspace validation rejects forged fields, invalid calendar and unavailable media',()=>{
    assert.throws(()=>parse(fields,{...base,status:'approved'}));
    assert.equal(scheduleInstant('2026-02-30','10:00'),null);
    assert.equal(scheduleInstant('2030-01-01','12:00'),Date.parse('2030-01-01T08:00:00Z'));
    assert.throws(()=>validateContent({...base,mediaIds:[randomUUID()]},[],true));
    assert.throws(()=>validateContent({...base,platforms:['instagram']},[],true));
    assert.throws(()=>validateContent({...base,platforms:['x'],caption:'a'.repeat(281)},[],true));
});
test('upload metadata rejects path traversal, unsupported MIME and oversized files',()=>{
    const metadata={name:'image.png',mime:'image/png',length:png.length,lastModified:123};
    assert.equal(uploadMetadata(metadata).type,'image/png');
    for(const bad of [{name:'../image.png'},{mime:'text/html'},{name:'file.svg'},{length:MAX_IMAGE+1},{lastModified:-1}])assert.throws(()=>uploadMetadata({...metadata,...bad}));
});
test('Windows NTFS 8.3 path aliases resolve under the same verified directory chain',async()=>{
    // Reproduce the reported short TEMP path independently of the test host OS.
    const original=String.raw`C:\Users\ALPHAO~1\AppData\Local\Temp\aosmm-check`;
    const expected=String.raw`C:\Users\AlphaOmega\AppData\Local\Temp\aosmm-check`;
    const directory={isDirectory:()=>true,isSymbolicLink:()=>false};
    const fs={lstat:async()=>directory,realpath:async p=>p.replace('ALPHAO~1','AlphaOmega'),mkdir:async()=>assert.fail('All fixture directories exist')};
    assert.equal(await prepareStorageDirectory(original,fs,win32,true),expected);
    // A path that resolves to a different canonical parent is NOT an alias.
    const redirected={...fs,realpath:async p=>p.endsWith('aosmm-check')?String.raw`C:\Other\aosmm-check`:fs.realpath(p)};
    await assert.rejects(prepareStorageDirectory(original,redirected,win32,true),/Unsafe media directory/);
});
test('storage refuses an actual junction/symlink at the root or any ancestor',async()=>{
    const dir=await mkdtemp(join(tmpdir(),'aosmm-link-test-'));
    const real=join(dir,'actual'),alias=join(dir,'redirect');
    try{
        await mkdir(real);
        // Windows directory junctions are supported without enabling developer-mode symlinks.
        await symlink(real,alias,process.platform==='win32'?'junction':'dir');
        await assert.rejects(prepareStorageDirectory(alias),/Unsafe media directory/);
        await assert.rejects(prepareStorageDirectory(join(alias,'should-not-exist')),/Unsafe media directory/);
        assert.deepEqual(await readdir(real),[]);
    }finally{await rm(dir,{recursive:true,force:true});}
});
test('real HTTP workspace routes: protected media, owner writes, decisions, versions, archival and import',async()=>{
    const root=await mkdtemp(join(tmpdir(),'aosmm-workspace-'));
    const db=fakeDb(),storage=createStorage(root),hooks=[];
    const queue={syncPost:async(tx,id)=>{assert.equal(tx,db);const p=tx.state.posts.find(x=>x.id===id);hooks.push({status:p.workspaceStatus,archived:Boolean(p.archivedAt),decisions:tx.state.decisions.length});}};
    const workspace=createWorkspace(db,auth,storage,queue),config=readConfig({AOSMM_LOG_LEVEL:'silent'});
    const runtime=await startServer({config,port:0,auth,workspace});
    async function request(path,{user=admin,method='GET',body,binary,csrf=true,headers={}}={}){
        const r=await fetch(runtime.url+'/api/v1'+path,{method,headers:{Origin:config.origins[0],...(csrf?{'X-AOSMM-Request':'1'}:{}),...(user?{Authorization:'Bearer '+token(user)}:{}),...(body?{'Content-Type':'application/json'}:{}),...headers},...(body?{body:JSON.stringify(body)}:binary?{body:binary}:{})});
        return {status:r.status,data:r.headers.get('content-type')?.includes('application/json')?await r.json():Buffer.from(await r.arrayBuffer())};
    }
    const post=(path,body,user=admin)=>request('/workspace'+path,{method:'POST',body,user});
    const upload=(bytes,user=staff)=>request('/workspace/media',{method:'POST',user,binary:bytes,headers:{'Content-Type':'application/octet-stream','X-AOSMM-Filename':'flyer.png','X-AOSMM-Mime':'image/png','X-AOSMM-Last-Modified':'123'}});
    const item=p=>({id:p.id,version:p.version});
    try{
        assert.equal((await request('/workspace/posts',{user:null})).status,401);
        assert.equal((await request('/workspace/posts',{method:'POST',csrf:false,body:{}})).status,403);
        assert.equal((await upload(Buffer.from('not png'))).status,400);
        const uploaded=await upload(png);assert.equal(uploaded.status,201,JSON.stringify(uploaded.data));const media=uploaded.data.data.record;
        assert.ok((await upload(png)).data.data.duplicate);
        assert.deepEqual((await request('/workspace/media/'+media.id+'/file',{user:other})).data,png);
        assert.equal((await request('/workspace/media/'+media.id+'/file',{user:null})).status,401);
        assert.equal((await post('/media/actions',{items:[item(media)],name:'Changed'},other)).status,403);
        const created=await post('/posts',{id:randomUUID(),status:'pendingApproval',values:{...base,mediaIds:[media.id]}},staff);
        assert.equal(created.status,201,JSON.stringify(created.data));let p=created.data.data;
        assert.equal(p.status,'pendingApproval');assert.equal(db.state.revisions.length,1);
        assert.equal((await post('/posts/actions',{items:[item(p)],action:'approve'},staff)).status,403);
        assert.equal((await post('/posts/actions',{items:[item(p)],action:'delete'},other)).status,403);
        const before=p;
        const approve=await post('/posts/actions',{items:[item(p)],action:'approve'});
        assert.equal(approve.status,200,JSON.stringify(approve.data));p=approve.data.data[0];assert.equal(p.status,'approved');
        assert.equal(db.state.decisions[0].revisionId,p.revisionId);
        assert.deepEqual(hooks,[{status:'approved',archived:false,decisions:1}]);
        // Inject an already persisted receipt into the transaction test double.
        db.state.targets.find(t=>t.revisionId===p.revisionId).queuePlans=[{dispatch:{state:'PUBLISHED',externalPostId:'provider_fixture'}}];
        const publishedList=await request('/workspace/posts',{user:other});
        assert.equal(publishedList.status,200);
        const publishedRow=publishedList.data.data.items.find(row=>row.id===p.id);
        assert.equal(publishedRow.displayStatus,'published');
        assert.equal(publishedRow.status,'approved');
        assert.equal(publishedRow.version,p.version);
        assert.equal(db.state.posts[0].workspaceStatus,'approved');
        assert.ok(!JSON.stringify(publishedRow).includes('provider_fixture'));

        assert.equal((await post('/posts/actions',{items:[item(before)],action:'delete'})).status,409);
        const edited=await post('/posts/actions',{items:[item(p)],action:'edit',values:{title:'Edited'}},staff);
        assert.equal(edited.status,200,JSON.stringify(edited.data));p=edited.data.data[0];assert.equal(p.status,'pendingApproval');assert.equal(p.revisionNumber,2);assert.equal(p.displayStatus,'pendingApproval');
        assert.equal((await post('/media/actions',{items:[item(media)]},staff)).data.data.protected,1);
        assert.equal((await post('/posts/actions',{items:[item(p)],action:'delete'},staff)).status,200);
        assert.equal((await post('/media/actions',{items:[item(media)]},staff)).data.data.changed,1);
        assert.equal((await request('/workspace/media/'+media.id+'/file')).status,404);
        assert.equal(db.state.posts.length,1);assert.equal(db.state.revisions.length,2);
        assert.deepEqual(hooks.map(x=>[x.status,x.archived]),[['approved',false],['pendingApproval',false],['pendingApproval',true]]);
        const imported={id:randomUUID(),status:'pendingApproval',values:base,legacy:{sourceId:'old',originalStatus:'scheduled',history:[]}};
        assert.equal((await post('/posts',imported,staff)).status,403);
        const first=(await post('/posts',imported)).data.data;assert.equal(first.status,'draft');
        const again=(await post('/posts',{...imported,id:randomUUID()})).data.data;assert.equal(again.id,first.id);assert.ok(again.alreadyImported);
        assert.equal((await request('/publish',{method:'POST',body:{}})).status,404);
        assert.ok(db.state.audit.some(a=>a.action==='POST_APPROVE'));
    }finally{await runtime.stop();await rm(root,{recursive:true,force:true});}
});
test('migration is additive and workspace role cannot delete or publish',async()=>{
    const migration=await readFile(new URL('../prisma/migrations/20261218_000003_workspace/migration.sql',import.meta.url),'utf8');
    const permissions=await readFile(new URL('../prisma/step19-permissions.sql',import.meta.url),'utf8');
    assert.doesNotMatch(migration,/DROP TABLE|DROP COLUMN|TRUNCATE|DELETE FROM/i);
    assert.match(permissions,/DENY INSERT, UPDATE, DELETE ON OBJECT::dbo.\[PublicationJob\]/);
    assert.match(permissions,/DENY UPDATE, DELETE ON OBJECT::dbo.\[PostRevision\]/);
});

test('SQL Server dependent DDL is compiled only after all additive columns exist',async()=>{
    const sql=await readFile(new URL('../prisma/migrations/20261218_000003_workspace/migration.sql',import.meta.url),'utf8');
    const boundary=sql.indexOf("EXEC sys.sp_executesql N'");
    assert.ok(boundary>0);
    const additions=sql.slice(0,boundary);
    const dependent=sql.slice(boundary);
    for(const table of ['MediaAsset','Post','PostRevision'])assert.ok(additions.includes('ALTER TABLE [dbo].['+table+'] ADD'));
    assert.doesNotMatch(additions,/CREATE INDEX|ADD CONSTRAINT \[Post_workspace/);
    for(const name of ['MediaAsset_workspaceManaged_archivedAt_id_idx','Post_workspaceOwnerId_archivedAt_id_idx','Post_workspaceOwnerId_fkey','Post_workspace_status_ck','Post_workspace_history_json_ck','Post_workspace_legacy_json_ck','PostRevision_workspace_json_ck'])assert.ok(dependent.includes(name),name);
    assert.match(dependent,/N''draft'',N''pendingApproval'',N''approved'',N''scheduled'',N''rejected''/);
    assert.match(sql,/SET XACT_ABORT ON;[\s\S]*BEGIN TRANSACTION;[\s\S]*EXEC sys\.sp_executesql[\s\S]*COMMIT TRANSACTION;[\s\S]*ROLLBACK TRANSACTION;[\s\S]*THROW;/);
    // SQL Server actual compile/execution occurs in the installer rehearsal.
});

test('publication display uses only confirmed current revision targets and preserves workflow status',()=>{
    const target=(state,externalPostId)=>({queuePlans:[{dispatch:{state,externalPostId}}]});
    const receipt=target('PUBLISHED','facebook_123');
    const manual=target('MANUAL_RECORDED','reported_123');
    assert.equal(publicationDisplayStatus('scheduled',[receipt]),'published');
    assert.equal(publicationDisplayStatus('scheduled',[receipt,{}]),'partiallyPublished');
    assert.equal(publicationDisplayStatus('scheduled',[receipt,manual]),'partiallyPublished');
    assert.equal(publicationDisplayStatus('approved',[manual]),'manualPublished');
    assert.equal(publicationDisplayStatus('scheduled',[target('PUBLISHED',null)]),'publicationUncertain');
    assert.equal(publicationDisplayStatus('scheduled',[target('SENDING')]),'publishing');
    assert.equal(publicationDisplayStatus('scheduled',[target('UNCERTAIN')]),'publicationUncertain');
    assert.equal(publicationDisplayStatus('scheduled',[target('BLOCKED')]),'publicationBlocked');
    assert.equal(publicationDisplayStatus('scheduled',[target('ARMED')]),'scheduled');
    assert.equal(publicationDisplayStatus('pendingApproval',[{}]),'pendingApproval');
});


test('single approval binds reviewed current destinations atomically and sends only on worker due time',async()=>{
    const root=await mkdtemp(join(tmpdir(),'aosmm-single-approval-'));
    const db=fakeDb(),key='c'.repeat(64),secret='FIXTURE_TOKEN_NOT_REAL_123456',storage=createStorage(root),sent=[];
    let now=new Date();
    const queue=createQueue(db,auth,{clock:()=>now,executionEnabled:true});
    const execution=createExecution(db,auth,storage,key,{clock:()=>now,verify:async()=>({externalAccountId:'42'}),
        publish:async args=>{sent.push(args.accountId);assert.equal(args.token,secret);return '42_123';}});
    db.state.connections.push({platformId:'facebook',externalAccountId:'42',displayName:'Fixture Page',version:3,status:'VERIFIED',encryptedToken:createVault(key).seal('facebook','42',secret)});
    const workspace=createWorkspace(db,auth,storage,queue,execution),legacy=createWorkspace(db,auth,storage,queue);
    const config=readConfig({AOSMM_LOG_LEVEL:'silent'}),runtime=await startServer({config,port:0,auth,workspace});
    const claims={user:admin};
    const create=async(values=base)=>workspace.create({user:staff},{id:randomUUID(),status:'pendingApproval',values});
    const item=p=>({id:p.id,version:p.version});
    const bind=t=>({targetId:t.targetId,accountId:t.accountId,connectionVersion:t.connectionVersion});
    async function request(path,body,user=admin){
        const r=await fetch(runtime.url+'/api/v1/workspace'+path,{method:'POST',headers:{Origin:config.origins[0],'X-AOSMM-Request':'1',Authorization:'Bearer '+token(user),'Content-Type':'application/json'},body:JSON.stringify(body)});
        return {status:r.status,data:await r.json()};
    }
    try{
        // Older planning-only approval is never upgraded by a scan or reconnect.
        const old=await create();await legacy.actions(claims,{action:'approve',items:[item(old)]});
        await queue.tick();await execution.tick();assert.equal(db.state.dispatches.length,0);assert.equal(sent.length,0);
        const future=new Date(Date.now()+86400000+14400000).toISOString();
        const p=await create({...base,platforms:['facebook','x'],scheduleMode:'later',scheduleDate:future.slice(0,10),scheduleTime:future.slice(11,16)});
        const body={items:[item(p)]};
        assert.equal((await request('/posts/approval-preview',body,staff)).status,403);
        const preview=await request('/posts/approval-preview',body);assert.equal(preview.status,200);
        assert.ok(!JSON.stringify(preview).includes(secret));
        const targets=preview.data.data.targets;assert.deepEqual(targets.map(t=>t.availability).sort(),['AUTOMATIC','MANUAL']);
        const auto=targets.filter(t=>t.availability==='AUTOMATIC').map(bind);
        assert.equal(auto[0].accountId,'42');
        assert.equal((await request('/posts/actions',{...body,action:'approve',destinations:auto},staff)).status,403);
        assert.equal((await request('/posts/actions',{...body,action:'approve'})).status,409);
        assert.equal((await request('/posts/actions',{...body,action:'approve',destinations:[]})).status,409);
        db.state.connections[0].version++;
        assert.equal((await request('/posts/actions',{...body,action:'approve',destinations:auto})).status,409);
        assert.equal(db.state.dispatches.length,0);assert.equal(db.state.decisions.filter(d=>d.revisionId===p.revisionId).length,0);
        const refreshed=(await request('/posts/approval-preview',body)).data.data.targets.filter(t=>t.availability==='AUTOMATIC').map(bind);
        db.state.control.paused=true;
        const approved=await request('/posts/actions',{...body,action:'approve',destinations:refreshed});
        assert.equal(approved.status,200,JSON.stringify(approved.data));assert.equal(approved.data.data[0].status,'scheduled');
        assert.equal(db.state.dispatches.length,1);assert.equal(db.state.dispatches[0].state,'ARMED');assert.equal(db.state.dispatches[0].reason,'APPROVAL_AUTHORIZED');
        assert.equal(db.state.dispatches[0].actorId,admin.id);assert.equal(sent.length,0);
        assert.equal((await request('/posts/actions',{...body,action:'approve',destinations:refreshed})).status,409);
        await execution.tick();assert.equal(sent.length,0);db.state.control.paused=false;
        await execution.tick();assert.equal(sent.length,0);
        now=new Date(approved.data.data[0].scheduledAt);await execution.tick();await execution.tick();
        assert.deepEqual(sent,['42']);assert.equal(db.state.dispatches[0].state,'PUBLISHED');
        assert.equal((await workspace.postsList(claims,50)).items.find(x=>x.id===p.id).displayStatus,'partiallyPublished');
        // A revision of the same post may not repeat an already attempted destination.
        const edited=(await workspace.actions(claims,{action:'edit',items:[item(approved.data.data[0])],values:{title:'Edited published post',scheduleMode:'afterApproval',scheduleDate:'',scheduleTime:''}}))[0];
        const editedPreview=(await workspace.previewApproval(claims,[item(edited)])).targets;
        assert.equal(editedPreview.find(t=>t.platformId==='facebook').availability,'PREVIOUS_ATTEMPT');
        await workspace.actions(claims,{action:'approve',items:[item(edited)],destinations:[]});await execution.tick();assert.equal(sent.length,1);
        const newTarget=editedPreview.find(t=>t.platformId==='facebook').targetId;
        await assert.rejects(execution.arm(claims,newTarget,{version:0,accountId:'42',connectionVersion:4,expectedAccountId:'42'}),e=>e.status===409);
        // An unconnected target does not become authorized when the account later connects.
        db.state.connections[0].status='DISCONNECTED';
        const unconnected=await create();const disconnected=(await workspace.previewApproval(claims,[item(unconnected)])).targets;
        assert.equal(disconnected[0].availability,'NOT_CONNECTED');
        db.state.connections[0].status='VERIFIED';
        await assert.rejects(workspace.actions(claims,{action:'approve',items:[item(unconnected)],destinations:[]}),e=>e.status===409);
        // A disconnected-at-confirmation target can be approved without any automatic dispatch.
        db.state.connections[0].status='DISCONNECTED';
        await workspace.actions(claims,{action:'approve',items:[item(unconnected)],destinations:[]});
        db.state.connections[0].status='VERIFIED';await queue.tick();await execution.tick();
        assert.equal(db.state.dispatches.length,1);assert.equal(sent.length,1);
        // Batch failures roll back approval, plans, audit writes, and ARMED rows together.
        const first=await create(),second=await create(),items=[item(first),item(second)];
        const batch=(await workspace.previewApproval(claims,items)).targets.map(bind);
        const count=db.state.dispatches.length,decisions=db.state.decisions.length,plans=db.state.plans.length;
        const original=db.publicationDispatch.create;let writes=0;
        db.publicationDispatch.create=async args=>{if(++writes===2)throw Error('Injected SQL failure');return original(args);};
        await assert.rejects(workspace.actions(claims,{action:'approve',items,destinations:batch}),/Injected SQL failure/);
        db.publicationDispatch.create=original;
        assert.equal(db.state.dispatches.length,count);assert.equal(db.state.decisions.length,decisions);assert.equal(db.state.plans.length,plans);
        assert.equal(db.state.posts.find(x=>x.id===first.id).workspaceStatus,'pendingApproval');
        assert.equal(db.state.posts.find(x=>x.id===second.id).workspaceStatus,'pendingApproval');
        // Immediate-after-approval text publishes on the worker, never in the approval HTTP request.
        const immediate=await create(),immediateItems=[item(immediate)];
        const immedBindings=(await workspace.previewApproval(claims,immediateItems)).targets.map(bind);
        const immediatelyApproved=(await workspace.actions(claims,{action:'approve',items:immediateItems,destinations:immedBindings}))[0];
        assert.equal(immediatelyApproved.scheduledAt,null);assert.ok(immediatelyApproved.publicationDueAt);assert.equal(sent.length,1);
        await execution.tick();await execution.tick();assert.deepEqual(sent,['42','42']);
        assert.equal((await workspace.postsList(claims,50)).items.find(x=>x.id===immediate.id).displayStatus,'published');

    }finally{await runtime.stop();await rm(root,{recursive:true,force:true});}
});

test('removing scheduled content atomically cancels authorization, preserves receipts and rejects an active claim',async()=>{
    const db=fakeDb(),queue=createQueue(db,auth,{executionEnabled:true});
    const storage={open:async()=>{}},key='e'.repeat(64);
    const execution=createExecution(db,auth,storage,key,{verify:async()=>({externalAccountId:'42'}),publish:async()=>{throw Error('must not publish');}});
    db.state.connections.push({platformId:'facebook',externalAccountId:'42',displayName:'Fixture',version:1,status:'VERIFIED',encryptedToken:createVault(key).seal('facebook','42','FIXTURE_TOKEN_NOT_REAL_123456')});
    const workspace=createWorkspace(db,auth,storage,queue,execution),claims={user:admin};
    const create=async()=>{
        const p=await workspace.create(claims,{id:randomUUID(),status:'pendingApproval',values:base});
        const item={id:p.id,version:p.version};
        const targets=(await workspace.previewApproval(claims,[item])).targets.map(({targetId,accountId,connectionVersion})=>({targetId,accountId,connectionVersion}));
        return (await workspace.actions(claims,{action:'approve',items:[item],destinations:targets}))[0];
    };
    const p=await create(),d=db.state.dispatches[0];
    await workspace.actions(claims,{action:'delete',items:[{id:p.id,version:p.version}]});
    assert.equal(d.state,'CANCELLED');assert.equal(d.reason,'POST_ARCHIVED');
    assert.equal(db.state.plans[0].state,'INVALIDATED');
    assert.equal((await workspace.postsList(claims,50)).items.length,0);
    const next=await create(),sending=db.state.dispatches.at(-1);
    sending.state='SENDING';
    await assert.rejects(workspace.actions(claims,{action:'delete',items:[{id:next.id,version:next.version}]}),e=>e.status===409);
    assert.equal(db.state.posts.find(x=>x.id===next.id).archivedAt,null);
    const receipt=db.state.dispatches.at(-1);receipt.state='PUBLISHED';receipt.externalPostId='42_99';
    await workspace.actions(claims,{action:'delete',items:[{id:next.id,version:next.version}]});
    assert.equal(receipt.state,'PUBLISHED');assert.equal(receipt.externalPostId,'42_99');
});
