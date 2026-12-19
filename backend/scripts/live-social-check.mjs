/** SQL/HTTP live validation WITHOUT provider credentials or network calls.
 * Any temporary sealed test data stays in a transaction deliberately rolled back. */
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {createDatabase} from '../src/database/client.js';
import {createAuth} from '../src/modules/auth/service.js';
import {createSocial} from '../src/modules/social/service.js';
import {createVault} from '../src/modules/social/vault.js';
import {startServer} from '../src/http/server.js';
import {readConfig} from '../src/config/environment.js';
let db,runtime,stage='configuration';
try{
    const chunks=[];for await(const c of process.stdin)chunks.push(c);
    const credentials=JSON.parse(Buffer.concat(chunks).toString('utf8').replace(/^\uFEFF/,''));
    db=createDatabase();assert.equal(await db.status(),'connected');const client=db.prisma;
    const key=process.env.AOSMM_AUTH_KEY;
    stage='actual SQL account connection slots and privileges';
    const grants=(await client.$queryRaw`SELECT CAST(HAS_PERMS_BY_NAME('dbo.SocialConnection','OBJECT','SELECT') AS int) AS canRead,
        CAST(HAS_PERMS_BY_NAME('dbo.SocialConnection','OBJECT','UPDATE','encryptedToken','COLUMN') AS int) AS canChangeCredential,
        CAST(HAS_PERMS_BY_NAME('dbo.SocialConnection','OBJECT','UPDATE','platformId','COLUMN') AS int) AS canChangePlatform,
        CAST(HAS_PERMS_BY_NAME('dbo.SocialConnection','OBJECT','INSERT') AS int) AS canInsert,
        CAST(HAS_PERMS_BY_NAME('dbo.SocialConnection','OBJECT','DELETE') AS int) AS canDelete,
        CAST(HAS_PERMS_BY_NAME('dbo.PublicationJob','OBJECT','INSERT') AS int) AS canPublish`)[0];
    for(const field of ['canRead','canChangeCredential'])assert.equal(Number(grants[field]),1);
    for(const field of ['canChangePlatform','canInsert','canDelete','canPublish'])assert.equal(Number(grants[field]),0);
    const existing=await client.socialConnection.findMany({orderBy:{platformId:'asc'}});assert.deepEqual(existing.map(x=>x.platformId),['facebook','instagram','threads']);
    console.log('PASS: real SQL connection slots and restricted application grants');
    stage='encrypted write and rollback';
    const slot=existing[0],vault=createVault(key),secret=randomBytes(32).toString('base64url'),sealed=vault.seal(slot.platformId,'987654321',secret);
    const undo=new Error('intentional rollback');
    try{
        await client.$transaction(async tx=>{
            const result=await tx.socialConnection.updateMany({where:{platformId:slot.platformId,version:slot.version},data:{externalAccountId:'987654321',displayName:'Temporary SQL diagnostic',encryptedToken:sealed,status:'VERIFIED',lastCheckedAt:new Date(),version:{increment:1}}});
            assert.equal(result.count,1);const stored=await tx.socialConnection.findUnique({where:{platformId:slot.platformId}});
            assert.equal(stored.encryptedToken,sealed);assert.ok(!stored.encryptedToken.includes(secret));assert.equal(vault.open(slot.platformId,stored.externalAccountId,stored.encryptedToken),secret);
            throw undo;
        },{isolationLevel:'Serializable'});
        assert.fail('Expected rollback');
    }catch(e){assert.equal(e?.message,undo.message);}
    const after=await client.socialConnection.findMany({orderBy:{platformId:'asc'}});assert.deepEqual(after,existing);
    console.log('PASS: real SQL encrypted credential write/read and complete transaction rollback; no diagnostic account retained');
    stage='real administrator HTTP and read-only connection metadata';
    const config=readConfig({AOSMM_LOG_LEVEL:'silent'}),auth=createAuth(client,key);
    const social=createSocial(client,auth,key,{verify:async()=>{throw new Error('External network calls are forbidden during installation validation.');}});
    runtime=await startServer({config,port:0,auth,social,databaseStatus:()=>db.status()});
    let token,cookie;
    async function call(path,{method='GET',body,authenticated=true,csrf=true}={}){
        const r=await fetch(runtime.url+'/api/v1'+path,{method,headers:{Origin:config.origins[0],...(csrf?{'X-AOSMM-Request':'1'}:{}),...(token&&authenticated?{Authorization:'Bearer '+token}:{}),...(cookie&&authenticated?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
        return {status:r.status,cookie:r.headers.get('set-cookie')?.split(';')[0],data:await r.json()};
    }
    const checked=(r,status=200)=>{assert.equal(r.status,status);return r.data.data;};
    const post=(path,body)=>call(path,{method:'POST',body});
    assert.equal((await call('/social',{authenticated:false})).status,401);
    const signIn=await post('/auth/login',{email:credentials.email,password:credentials.password}),session=checked(signIn);token=session.accessToken;cookie=signIn.cookie;assert.ok(session.user.roles.includes('ADMINISTRATOR'));
    const page=checked(await call('/social'));assert.equal(page.items.length,5);assert.equal(page.externalPublishingEnabled,false);
    for(const item of page.items){assert.equal(item.publishingPermissionVerified,false);assert.equal(Object.hasOwn(item,'encryptedToken'),false);}
    assert.equal(page.items.filter(x=>x.status==='MANUAL_ONLY').length,2);
    console.log('PASS: authorized SQL-backed account list; credentials never returned');
    stage='CSRF and manual channel protection';
    assert.equal((await call('/social/facebook/connect',{method:'POST',csrf:false,body:{}})).status,403);
    assert.equal((await post('/social/facebook/connect',{version:1,expectedIdentity:'42',accessToken:'invalid'})).status,400);
    assert.equal((await post('/social/x/connect',{version:1,expectedIdentity:'42',accessToken:secret})).status,400);
    assert.equal((await post('/social/tiktok/connect',{version:1,expectedIdentity:'42',accessToken:secret})).status,400);
    assert.equal((await post('/publish',{})).status,404);
    console.log('PASS: rejects forged credentials, unsupported channels, CSRF and publishing');
    stage='logout and no credential changes';
    checked(await post('/auth/logout',{}));assert.equal((await call('/social')).status,401);
    assert.deepEqual(await client.socialConnection.findMany({orderBy:{platformId:'asc'}}),existing);
    console.log('PASS: logout revokes access and existing connections remain byte-identical');
    console.log('STEP 21 LIVE LOCAL CHECKS PASSED (5/5). External provider authorization was not attempted.');
}catch(error){
    const code=typeof error?.code==='string'&&/^(P[0-9]{4}|ERR_ASSERTION)$/.test(error.code)?' ['+error.code+']':'';
    console.error('STEP 21 LIVE LOCAL CHECKS FAILED at: '+stage+code+'. No credentials or database details printed.');process.exitCode=1;
}finally{await runtime?.stop();await db?.close();}
