/** Real SQL + authenticated HTTP + real disk check. Diagnostic rows are archived, not deleted.
 * This exercises the exact runtime SQL permissions without creating users or publishing.
 */
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createDatabase} from '../src/database/client.js';
import {createAuth} from '../src/modules/auth/service.js';
import {createWorkspace} from '../src/modules/workspace/service.js';
import {createStorage} from '../src/modules/workspace/storage.js';
import {startServer} from '../src/http/server.js';
import {readConfig} from '../src/config/environment.js';
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=','base64');
// Unique valid ancillary PNG text chunk, so diagnostic uploads cannot archive a user's duplicate.
function diagnosticPng(id){
    const data=Buffer.from('AOSMM-Diagnostic\0'+id),type=Buffer.from('tEXt'),crcInput=Buffer.concat([type,data]);
    let crc=0xffffffff;for(const byte of crcInput){crc^=byte;for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
    const size=Buffer.alloc(4),checksum=Buffer.alloc(4);size.writeUInt32BE(data.length);checksum.writeUInt32BE((crc^0xffffffff)>>>0);
    return Buffer.concat([png.subarray(0,-12),size,type,data,checksum,png.subarray(-12)]);
}
let db,runtime,stage='configuration';
try{
    const chunks=[];for await(const c of process.stdin)chunks.push(c);
    const credentials=JSON.parse(Buffer.concat(chunks).toString('utf8').replace(/^\uFEFF/,''));
    db=createDatabase();assert.equal(await db.status(),'connected');
    const client=db.prisma;
    stage='least privilege';
    const grants=(await client.$queryRaw`SELECT CAST(HAS_PERMS_BY_NAME('dbo.Post','OBJECT','INSERT') AS int) AS postInsert,
      CAST(HAS_PERMS_BY_NAME('dbo.MediaAsset','OBJECT','INSERT') AS int) AS mediaInsert,
      CAST(HAS_PERMS_BY_NAME('dbo.PostRevision','OBJECT','UPDATE') AS int) AS revisionUpdate,
      CAST(HAS_PERMS_BY_NAME('dbo.Post','OBJECT','DELETE') AS int) AS postDelete,
      CAST(HAS_PERMS_BY_NAME('dbo.ApprovalDecision','OBJECT','UPDATE') AS int) AS decisionUpdate,
      CAST(HAS_PERMS_BY_NAME('dbo.PublicationJob','OBJECT','INSERT') AS int) AS publishInsert`)[0];
    for(const k of ['postInsert','mediaInsert'])assert.equal(Number(grants[k]),1);
    for(const k of ['revisionUpdate','postDelete','decisionUpdate','publishInsert'])assert.equal(Number(grants[k]),0);
    console.log('PASS: real SQL workspace privileges and immutable revisions');
    stage='login and protected endpoints';
    const config=readConfig({AOSMM_LOG_LEVEL:'silent'}),auth=createAuth(client,process.env.AOSMM_AUTH_KEY);
    runtime=await startServer({config,port:0,auth,workspace:createWorkspace(client,auth,createStorage()),databaseStatus:()=>db.status()});
    let token,cookie;
    async function call(path,{method='GET',body,bytes,headers={},authenticated=true}={}){
        const response=await fetch(runtime.url+'/api/v1'+path,{method,headers:{Origin:config.origins[0],'X-AOSMM-Request':'1',...(token&&authenticated?{Authorization:'Bearer '+token}:{}),...(cookie&&authenticated?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json'}:{}),...headers},...(body?{body:JSON.stringify(body)}:bytes?{body:bytes}:{})});
        return {status:response.status,cookie:response.headers.get('set-cookie')?.split(';')[0],data:response.headers.get('content-type')?.includes('application/json')?await response.json():Buffer.from(await response.arrayBuffer())};
    }
    const checked=(r,status=200)=>{assert.equal(r.status,status);return r.data.data;};
    assert.equal((await call('/workspace/posts',{authenticated:false})).status,401);
    const login=await call('/auth/login',{method:'POST',body:{email:credentials.email,password:credentials.password}});const session=checked(login);token=session.accessToken;cookie=login.cookie;assert.ok(session.user.roles.includes('ADMINISTRATOR'));
    checked(await call('/workspace/posts'));checked(await call('/workspace/media'));
    console.log('PASS: actual authenticated workspace list and unauthenticated rejection');
    stage='disk upload and readback';
    const marker=randomUUID(),bytes=diagnosticPng(marker);
    const media=checked(await call('/workspace/media',{method:'POST',bytes,headers:{'Content-Type':'application/octet-stream','X-AOSMM-Filename':'diagnostic-'+marker+'.png','X-AOSMM-Mime':'image/png','X-AOSMM-Last-Modified':String(Date.now())}}),201);
    assert.equal(media.duplicate,false);assert.deepEqual((await call('/workspace/media/'+media.record.id+'/file')).data,bytes);
    console.log('PASS: real media metadata, file upload and byte-for-byte authenticated retrieval');
    stage='draft, submit, approve and revise';
    const id=randomUUID(),v={contentType:'post',title:'STEP 19 DIAGNOSTIC '+marker,caption:'Installation diagnostic, never publish.',campaign:'',expiresOn:'',platformCaptions:{},mediaIds:[media.record.id],platforms:['facebook'],scheduleMode:'afterApproval',scheduleDate:'',scheduleTime:'',timezone:'Asia/Dubai'};
    let p=checked(await call('/workspace/posts',{method:'POST',body:{id,status:'draft',values:v}}),201);
    async function action(action,extra={}){const result=await call('/workspace/posts/actions',{method:'POST',body:{action,items:[{id:p.id,version:p.version}],...extra}});return checked(result)[0];}
    p=await action('submit');assert.equal(p.status,'pendingApproval');p=await action('approve');assert.equal(p.status,'approved');
    const approvedRevision=p.revisionId;
    p=await action('edit',{values:{caption:'Edited diagnostic; reapproval required.'}});assert.equal(p.status,'pendingApproval');assert.notEqual(p.revisionId,approvedRevision);
    assert.equal(await client.approvalDecision.count({where:{revisionId:approvedRevision,decision:'APPROVED'}}),1);
    assert.equal(await client.approvalDecision.count({where:{revisionId:p.revisionId}}),0);
    assert.equal((await call('/publish',{method:'POST',body:{}})).status,404);
    console.log('PASS: SQL draft, immutable submitted revision, administrator decision, edit invalidation and disabled publishing');
    stage='archive and logout';
    const blocked=checked(await call('/workspace/media/actions',{method:'POST',body:{items:[{id:media.record.id,version:media.record.version}]}}));assert.equal(blocked.protected,1);
    p=await action('delete');assert.ok(p.archived);
    const archived=checked(await call('/workspace/media/actions',{method:'POST',body:{items:[{id:media.record.id,version:media.record.version}]}}));assert.equal(archived.changed,1);
    assert.equal((await call('/workspace/media/'+media.record.id+'/file')).status,404);
    checked(await call('/auth/logout',{method:'POST'}));assert.equal((await call('/workspace/posts')).status,401);
    console.log('PASS: protected referenced media, archive-only mutations and logout revocation');
    console.log('STEP 19 LIVE CHECKS PASSED (5/5). Archived diagnostic rows retained for audit.');
}catch{console.error('STEP 19 LIVE CHECKS FAILED at: '+stage+'. No credentials or database details printed.');process.exitCode=1;}
finally{await runtime?.stop();await db?.close();}
