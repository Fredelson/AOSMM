/** Actual SQL Server and HTTP integration on an ephemeral loopback port.
 * Uses the administrator credentials via stdin; does not create test staff or posts.
 * Login, refresh, reuse and logout are intentionally recorded in the audit log.
 */
import assert from 'node:assert/strict';
import {createDatabase} from '../src/database/client.js';
import {createAuth} from '../src/modules/auth/service.js';
import {startServer} from '../src/http/server.js';
import {readConfig} from '../src/config/environment.js';
let database,runtime;
try{
    const chunks=[];for await(const chunk of process.stdin)chunks.push(chunk);
    const {email,password}=JSON.parse(Buffer.concat(chunks).toString('utf8').replace(/^\uFEFF/,''));
    database=createDatabase();
    assert.equal(await database.status(),'connected');
    const db=database.prisma;
    const privileges=(await db.$queryRaw`SELECT DB_NAME() AS dbName, ORIGINAL_LOGIN() AS loginName,
      CAST(IS_SRVROLEMEMBER('sysadmin') AS int) AS sysAdmin,
      CAST(IS_MEMBER('db_owner') AS int) AS dbOwner,
      CAST(HAS_PERMS_BY_NAME('dbo.PublicationJob','OBJECT','INSERT') AS int) AS publishInsert,
      CAST(HAS_PERMS_BY_NAME('dbo.UserRole','OBJECT','INSERT') AS int) AS roleInsert,
      CAST(HAS_PERMS_BY_NAME('dbo.User','OBJECT','INSERT') AS int) AS userInsert,
      CAST(HAS_PERMS_BY_NAME('dbo.AuditEvent','OBJECT','UPDATE') AS int) AS auditUpdate,
      CAST(HAS_PERMS_BY_NAME('dbo.AuditEvent','OBJECT','DELETE') AS int) AS auditDelete`)[0];
    assert.equal(privileges.dbName,'AOSMM');assert.equal(privileges.loginName,'aosmm_app');
    for(const key of ['sysAdmin','dbOwner','publishInsert','auditUpdate','auditDelete'])assert.equal(Number(privileges[key]),0,key);
    assert.equal(Number(privileges.userInsert),1);assert.equal(Number(privileges.roleInsert),1);
    console.log('PASS: real SQL database and least-privilege application login');
    const auth=createAuth(db,process.env.AOSMM_AUTH_KEY),config=readConfig({AOSMM_LOG_LEVEL:'silent'});
    runtime=await startServer({config,port:0,auth,databaseStatus:()=>database.status()});
    const call=async(path,{method='GET',body,token,cookie,csrf=true}={})=>{
        const res=await fetch(runtime.url+'/api/v1'+path,{method,headers:{Origin:config.origins[0],...(csrf?{'X-AOSMM-Request':'1'}:{}),...(body?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{}),...(cookie?{Cookie:cookie}:{})},...(body?{body:JSON.stringify(body)}:{})});
        return {status:res.status,body:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};
    };
    assert.equal((await call('/admin/users')).status,401);
    assert.equal((await call('/auth/login',{method:'POST',csrf:false,body:{email,password}})).status,403);
    assert.equal((await call('/auth/register',{method:'POST',body:{}})).status,404);
    console.log('PASS: protected routes, CSRF, no registration');
    const login=await call('/auth/login',{method:'POST',body:{email,password}});
    assert.equal(login.status,200);assert.ok(login.body.data.user.roles.includes('ADMINISTRATOR'));assert.ok(login.cookie);
    const token=login.body.data.accessToken;
    assert.equal((await call('/admin/users',{token})).status,200);
    assert.equal((await call('/auth/sessions',{token})).status,200);
    assert.equal((await call('/publish',{method:'POST',token,body:{}})).status,404);
    console.log('PASS: real administrator login, protected account/session APIs, publishing disabled');
    const rotated=await call('/auth/refresh',{method:'POST',cookie:login.cookie});
    assert.equal(rotated.status,200);assert.notEqual(rotated.cookie,login.cookie);
    assert.equal((await call('/auth/refresh',{method:'POST',cookie:login.cookie})).status,401);
    assert.equal((await call('/auth/me',{token:rotated.body.data.accessToken})).status,401);
    console.log('PASS: real SQL refresh rotation, replay detection and revocation');
    const second=await call('/auth/login',{method:'POST',body:{email,password}});
    assert.equal(second.status,200);
    const secondToken=second.body.data.accessToken;
    const activity=await call('/admin/activity',{token:secondToken});
    assert.equal(activity.status,200);assert.ok(activity.body.data.some(e=>e.action==='REFRESH_REUSE'));
    assert.equal((await call('/auth/logout',{method:'POST',cookie:second.cookie})).status,200);
    assert.equal((await call('/auth/me',{token:secondToken})).status,401);
    console.log('PASS: real audit records and logout revocation');
    console.log('STEP 18 LIVE CHECKS PASSED (5/5)');
}catch{console.error('STEP 18 LIVE CHECKS FAILED. Inspect local configuration and privileges.');process.exitCode=1;}
finally{await runtime?.stop();await database?.close();}
