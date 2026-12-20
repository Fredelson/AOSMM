// Local administrator maintenance, stdin only for credentials. No provider or file operations.
import {createDatabase} from '../src/database/client.js';
import {createAuth,AuthError} from '../src/modules/auth/service.js';
import {workspaceCleanup} from '../src/modules/workspace/cleanup.js';

let db,auth,session;
try{
    const mode=process.argv[2];
    if(!['--preview','--apply-after-verified-backup'].includes(mode))throw new Error('Invalid maintenance mode');
    const chunks=[];for await(const chunk of process.stdin)chunks.push(chunk);
    const credentials=JSON.parse(Buffer.concat(chunks).toString('utf8').replace(/^\uFEFF/,''));
    if(typeof credentials.email!=='string'||typeof credentials.password!=='string')throw new Error('Invalid credentials');
    db=createDatabase();
    if(await db.status()!=='connected')throw new Error('Database unavailable');
    auth=createAuth(db.prisma,process.env.AOSMM_AUTH_KEY);
    session=await auth.login(credentials.email.trim().toLowerCase(),credentials.password);
    const claims=await auth.authenticate(session.accessToken);
    const apply=mode==='--apply-after-verified-backup';
    const result=await workspaceCleanup(db.prisma,auth,claims,{apply});
    console.log(JSON.stringify(result,null,2));
    console.log(apply?'PASS: workspace archived; no external content deleted.':'PASS: preview only; no content changed.');
    if(result.after?.media)console.log('NOTE: protected media referenced by other active records was retained.');
}catch(error){
    console.error('Cleanup failed:',error instanceof AuthError?error.message:'Database or maintenance operation unsuccessful.');
    process.exitCode=1;
}finally{
    if(session&&auth)try{await auth.logout(session.refresh,session.accessToken);}catch{console.error('Maintenance session logout failed.');process.exitCode=1;}
    if(db)await db.close();
}
