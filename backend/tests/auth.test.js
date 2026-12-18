/** Real HTTP + real KDF/JWT; in-memory Prisma contract double, not a SQL integration test. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {hashPassword,verifyPassword,tokenService} from '../src/modules/auth/crypto.js';
import {createAuth} from '../src/modules/auth/service.js';
import {startServer} from '../src/http/server.js';
import {readConfig} from '../src/config/environment.js';

const secret=randomBytes(32).toString('hex');
const pass='Temporary-test-password-123';
const origin='http://localhost:5173';
const clone=x=>structuredClone(x);
function fixture(){
    const users=[],sessions=[],spent=[],events=[],revisions=[],decisions=[];
    const matches=(r,w={})=>Object.entries(w).every(([k,v])=>v&&typeof v==='object'&&'gt' in v?r[k]>v.gt:r[k]===v);
    function base(rows){
        return {
            async findUnique({where:w}){return clone(rows.find(r=>matches(r,w))||null);},
            async findFirst({where:w}){return clone(rows.find(r=>matches(r,w))||null);},
            async findMany({where:w,select}){return clone(rows.filter(r=>matches(r,w)).map(r=>select?Object.fromEntries(Object.keys(select).filter(k=>select[k]).map(k=>[k,r[k]])):r));},
            async create({data}){const r={id:randomUUID(),createdAt:new Date(),...data};rows.push(r);return clone(r);},
            async update({where:w,data}){const r=rows.find(r=>matches(r,w));assert.ok(r);Object.assign(r,data);return clone(r);},
            async updateMany({where:w,data}){let count=0;for(const r of rows.filter(r=>matches(r,w))){Object.assign(r,data);count++;}return {count};}
        };
    }
    const user=base(users),session=base(sessions);
    const sessionFind=session.findUnique,userCreate=user.create;
    session.findUnique=async args=>{const row=await sessionFind(args);if(row&&args.include)row.user=clone(users.find(u=>u.id===row.userId));return row;};
    session.create=async({data})=>{const r={id:randomUUID(),createdAt:new Date(),revokedAt:null,...data};sessions.push(r);return clone(r);};
    user.create=async({data})=>userCreate({data:{failedLoginCount:0,lockedUntil:null,lastLoginAt:null,...data,roles:[{roleId:data.roles.create.roleId}]}});
    const db={user,refreshSession:session,rotatedRefreshToken:base(spent),auditEvent:base(events),postRevision:base(revisions),approvalDecision:base(decisions),$transaction:async fn=>fn(db)};
    return {db,users,sessions,spent,events,revisions,decisions};
}
test('Argon2id uses random salts; wrong passwords and malformed hashes fail',async()=>{
    const a=await hashPassword(pass),b=await hashPassword(pass);
    assert.notEqual(a,b);assert.match(a,/^argon2id-v1:/);
    assert.equal(await verifyPassword(pass,a),true);
    assert.equal(await verifyPassword('bad',a),false);
    assert.equal(await verifyPassword(pass,'malformed'),false);
    await assert.rejects(hashPassword('short'));
});
test('JWT signature, issuer, audience and expiration are enforced',()=>{
    const signer=tokenService(secret),token=signer.issue('user','session');
    assert.equal(signer.verify(token).sub,'user');
    assert.equal(tokenService(randomBytes(32).toString('hex')).verify(token),null);
    assert.equal(signer.verify(token.slice(0,-2)+'zz'),null);
    assert.equal(signer.verify('not-a-jwt'),null);
});
test('live HTTP auth flow (in-memory DB): CSRF, login, staff RBAC, rotation/replay, password change, audit, disable and no publishing',async()=>{
    const f=fixture(),passwordHash=await hashPassword(pass);
    const administrator={id:randomUUID(),email:'admin@example.test',displayName:'Administrator',enabled:true,roles:[{roleId:'ADMINISTRATOR'}],mustChangePassword:false,passwordHash,failedLoginCount:0,lockedUntil:null};
    f.users.push(administrator);
    const auth=createAuth(f.db,secret);
    const runtime=await startServer({config:readConfig({AOSMM_RATE_LIMIT:'1000',AOSMM_LOG_LEVEL:'silent'}),port:0,auth,databaseStatus:async()=> 'connected'});
    const call=async(path,{method='GET',body,token,cookie,csrf=true,requestOrigin=origin}={})=>{
        const response=await fetch(runtime.url+'/api/v1'+path,{method,headers:{Origin:requestOrigin,...(csrf?{'X-AOSMM-Request':'1'}:{}),...(body?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{}),...(cookie?{Cookie:cookie}:{})},...(body?{body:JSON.stringify(body)}:{})});
        return {status:response.status,body:await response.json(),cookie:response.headers.get('set-cookie'),headers:response.headers};
    };
    try{
        assert.equal((await call('/admin/users')).status,401);
        assert.equal((await call('/auth/login',{method:'POST',csrf:false,body:{email:administrator.email,password:pass}})).status,403);
        assert.equal((await call('/auth/login',{method:'POST',requestOrigin:'https://example.test',body:{email:administrator.email,password:pass}})).status,403);
        assert.equal((await call('/auth/register',{method:'POST',body:{}})).status,404);
        assert.equal((await call('/auth/login',{method:'POST',body:{email:administrator.email,password:'wrong'}})).status,401);
        assert.equal((await call('/auth/login',{method:'POST',body:{email:'unknown@example.test',password:'wrong'}})).status,401);
        const login=await call('/auth/login',{method:'POST',body:{email:administrator.email,password:pass}});
        assert.equal(login.status,200);assert.match(login.cookie,/HttpOnly/i);assert.match(login.cookie,/SameSite=Strict/i);
        assert.equal(login.headers.get('access-control-allow-credentials'),'true');
        assert.ok(!JSON.stringify(login.body).includes(passwordHash));
        const token=login.body.data.accessToken,cookie=login.cookie.split(';')[0];
        assert.equal((await call('/admin/users',{token})).status,200);
        const created=await call('/admin/users',{method:'POST',token,body:{email:'staff@example.test',displayName:'Staff',password:pass}});
        assert.equal(created.status,201);assert.ok(created.body.data.mustChangePassword);
        assert.equal((await call('/admin/users',{method:'POST',token,body:{email:'other@example.test',displayName:'Other',password:pass,role:'ADMINISTRATOR'}})).status,400);
        const staff=await call('/auth/login',{method:'POST',body:{email:'staff@example.test',password:pass}});
        const staffToken=staff.body.data.accessToken;
        assert.equal((await call('/admin/users',{token:staffToken})).status,403);
        assert.equal((await call('/auth/password',{method:'POST',token:staffToken,body:{current:pass,next:'New test staff password 123'}})).status,200);
        assert.equal((await call('/auth/me',{token:staffToken})).status,401);
        const activeStaff=await call('/auth/login',{method:'POST',body:{email:'staff@example.test',password:'New test staff password 123'}});
        const activeStaffToken=activeStaff.body.data.accessToken;
        const localBody={items:[{id:'local-post-1',title:'Demo',fingerprint:'a'.repeat(64)}],decision:'APPROVED'};
        assert.equal((await call('/admin/local-decisions',{method:'POST',token:activeStaffToken,body:localBody})).status,403);
        assert.equal((await call('/admin/local-decisions',{method:'POST',token,body:localBody})).status,200);
        const revisionId=randomUUID(),postId=randomUUID();
        f.revisions.push({id:revisionId,postId,revisionNumber:1,post:{archivedAt:null}});
        assert.equal((await call('/admin/revisions/'+revisionId+'/decision',{method:'POST',token:activeStaffToken,body:{decision:'APPROVED'}})).status,403);
        assert.equal((await call('/admin/revisions/'+revisionId+'/decision',{method:'POST',token,body:{decision:'APPROVED'}})).status,200);
        assert.equal((await call('/admin/revisions/'+revisionId+'/decision',{method:'POST',token,body:{decision:'APPROVED'}})).status,409);
        assert.equal((await call('/publish',{method:'POST',token,body:{}})).status,404);
        assert.equal((await call('/admin/users/'+administrator.id,{method:'PATCH',token,body:{enabled:false}})).status,403);
        assert.equal((await call('/admin/users/'+created.body.data.id,{method:'PATCH',token,body:{enabled:false}})).status,200);
        assert.equal((await call('/auth/me',{token:activeStaffToken})).status,401);
        const rotated=await call('/auth/refresh',{method:'POST',cookie});
        assert.equal(rotated.status,200);assert.notEqual(rotated.cookie.split(';')[0],cookie);
        assert.equal((await call('/auth/refresh',{method:'POST',cookie})).status,401);
        assert.equal((await call('/auth/me',{token:rotated.body.data.accessToken})).status,401);
        const again=await call('/auth/login',{method:'POST',body:{email:administrator.email,password:pass}});
        assert.equal((await call('/auth/logout',{method:'POST',cookie:again.cookie.split(';')[0]})).status,200);
        assert.equal((await call('/auth/me',{token:again.body.data.accessToken})).status,401);
        for(const event of ['LOGIN_FAILED','LOGIN_SUCCESS','STAFF_CREATED','PASSWORD_CHANGED','REFRESH_ROTATED','REFRESH_REUSE','LOCAL_APPROVED','REVISION_APPROVED','LOGOUT'])assert.ok(f.events.some(e=>e.action===event),event);
        assert.ok(!JSON.stringify(f.events).includes(pass));
    }finally{await runtime.stop();}
});
test('five failed attempts persist lockout; password does not bypass it',async()=>{
    const f=fixture(),passwordHash=await hashPassword(pass);
    const user={id:randomUUID(),email:'lock@example.test',displayName:'Lock test',enabled:true,roles:[{roleId:'STAFF'}],mustChangePassword:false,passwordHash,failedLoginCount:0,lockedUntil:null};
    f.users.push(user);const auth=createAuth(f.db,secret);
    for(let i=0;i<5;i++)await assert.rejects(auth.login(user.email,'wrong'),e=>e.status===401);
    assert.equal(user.failedLoginCount,5);assert.ok(user.lockedUntil>new Date());
    await assert.rejects(auth.login(user.email,pass),e=>e.status===401);
});

test('sessions are scoped to their owner; expired sessions and revocation fail closed',async()=>{
    const f=fixture(),passwordHash=await hashPassword(pass),auth=createAuth(f.db,secret);
    for(const email of ['one@example.test','two@example.test'])f.users.push({id:randomUUID(),email,displayName:email,enabled:true,roles:[{roleId:'STAFF'}],mustChangePassword:false,passwordHash,failedLoginCount:0,lockedUntil:null});
    const a=await auth.login(f.users[0].email,pass),b=await auth.login(f.users[1].email,pass);
    const ac=await auth.authenticate(a.accessToken),bc=await auth.authenticate(b.accessToken);
    assert.equal((await auth.sessions(ac)).length,1);
    assert.equal((await auth.sessions(ac))[0].tokenHash,undefined);
    await assert.rejects(auth.revoke(ac,bc.sid),e=>e.status===404);
    await auth.revoke(ac,ac.sid);
    await assert.rejects(auth.authenticate(a.accessToken),e=>e.status===401);
    assert.equal((await auth.authenticate(b.accessToken)).sub,f.users[1].id);
    f.sessions.find(s=>s.id===bc.sid).expiresAt=new Date(0);
    await assert.rejects(auth.authenticate(b.accessToken),e=>e.status===401);
    await assert.rejects(auth.refresh(b.refresh),e=>e.status===401);
});
test('runtime must receive a distinct, valid 256-bit authentication key',()=>{
    for(const key of [undefined,'short','z'.repeat(64)])assert.throws(()=>tokenService(key),/Invalid authentication key/);
});
