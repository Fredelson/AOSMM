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
import {createWorkspace} from '../src/modules/workspace/service.js';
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
    let state={posts:[],media:[],revisions:[],targets:[],links:[],decisions:[],audit:[]};
    function create(table,data){const r={createdAt:new Date(),updatedAt:new Date(),archivedAt:null,...data};state[table].push(r);return r;}
    function find(table,where){return state[table].find(r=>Object.entries(where).every(([k,v])=>r[k]===v));}
    function update(table,where,data){const row=find(table,where);if(!row)return null;for(const [k,v] of Object.entries(data))row[k]=v?.increment!==undefined?row[k]+v.increment:v;row.updatedAt=new Date();return row;}
    function post(p){return p?{...p,revisions:state.revisions.filter(r=>r.postId===p.id).sort((a,b)=>b.revisionNumber-a.revisionNumber).slice(0,1).map(r=>({...r,media:state.links.filter(l=>l.revisionId===r.id).map(l=>({...l,media:find('media',{id:l.mediaId})})),targets:state.targets.filter(t=>t.revisionId===r.id)}))}:null;}
    const many=(table,rows)=>{rows.forEach(x=>create(table,x));return {count:rows.length};};
    const db={
        get state(){return state;},
        async $transaction(fn){const before=structuredClone(state);try{return await fn(db);}catch(e){state=before;throw e;}},
        post:{create:async({data})=>create('posts',data),findUnique:async({where})=>post(find('posts',where)),findMany:async()=>state.posts.filter(p=>p.workspaceOwnerId&&!p.archivedAt).map(post),
            updateMany:async({where,data})=>({count:update('posts',where,data)?1:0})},
        postRevision:{create:async({data})=>create('revisions',data)},
        revisionMedia:{createMany:async({data})=>many('links',data),findFirst:async({where})=>state.links.find(l=>l.mediaId===where.mediaId&&!find('posts',{id:find('revisions',{id:l.revisionId}).postId}).archivedAt)},
        postTarget:{createMany:async({data})=>many('targets',data)},
        approvalDecision:{findFirst:async({where})=>find('decisions',where),create:async({data})=>create('decisions',data)},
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
        assert.equal((await post('/posts/actions',{items:[item(before)],action:'delete'})).status,409);
        const edited=await post('/posts/actions',{items:[item(p)],action:'edit',values:{title:'Edited'}},staff);
        assert.equal(edited.status,200,JSON.stringify(edited.data));p=edited.data.data[0];assert.equal(p.status,'pendingApproval');assert.equal(p.revisionNumber,2);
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
