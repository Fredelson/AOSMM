/** Local CLI only. Input JSON is delivered over stdin from masked PowerShell prompt. */
import { createDatabase } from '../src/database/client.js';
import { hashPassword,passwordValid } from '../src/modules/auth/crypto.js';
import { transaction,audit,createAuth } from '../src/modules/auth/service.js';
import { z } from 'zod';
const schema=z.object({displayName:z.string().trim().min(1).max(120),email:z.string().trim().toLowerCase().email().max(254),password:z.string().refine(passwordValid)}).strict();
let database;
try{
    const chunks=[];for await(const chunk of process.stdin)chunks.push(chunk);
    const input=schema.parse(JSON.parse(Buffer.concat(chunks).toString('utf8').replace(/^\uFEFF/,'')));
    database=createDatabase();
    if(!database.prisma||await database.status()!=='connected')throw Error('Database unavailable.');
    const db=database.prisma;
    // Fail rather than overwrite any existing admin or promote a staff account.
    const existing=await db.user.findFirst({where:{roles:{some:{roleId:'ADMINISTRATOR'}}},include:{roles:true}});
    if(existing){
        if(existing.email.toLowerCase()!==input.email||!existing.enabled)throw Error('An administrator already exists.');
        const auth=createAuth(db,process.env.AOSMM_AUTH_KEY);
        const session=await auth.login(input.email,input.password);
        await auth.logout(session.refresh);
        console.log('Existing administrator verified; no account replaced.');
    }else{
        const passwordHash=await hashPassword(input.password);
        await transaction(db,async tx=>{
            if(await tx.userRole.findFirst({where:{roleId:'ADMINISTRATOR'}}))throw Error('Administrator already exists.');
            if(await tx.user.findUnique({where:{email:input.email}}))throw Error('Email already used.');
            const user=await tx.user.create({data:{email:input.email,displayName:input.displayName,passwordHash,enabled:true,mustChangePassword:false,roles:{create:{roleId:'ADMINISTRATOR'}}}});
            await audit(tx,user.id,'ADMIN_BOOTSTRAPPED','User',user.id);
        });
        console.log('Administrator securely created.');
    }
}catch{console.error('Administrator provisioning failed. Check input, existing account and database permissions.');process.exitCode=1;}
finally{await database?.close();}
