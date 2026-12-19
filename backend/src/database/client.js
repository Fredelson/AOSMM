/** Database access restricted to the local dedicated AOSMM SQL Server instance. */
import { PrismaClient } from '@prisma/client';
import { PrismaMssql } from '@prisma/adapter-mssql';

export const expectedPlatforms = Object.freeze(['facebook','instagram','threads','tiktok','x']);

// Only generated local passwords are accepted. No arbitrary connection URL or remote server.
export function databaseConfig(env = process.env) {
    const password = env.AOSMM_DB_PASSWORD;
    if (password == null || password === '') return null;
    if (!/^Aa1![0-9a-f]{64}$/.test(password)) throw new Error('Invalid database credential configuration.');
    return {
        server:'127.0.0.1',port:14330,database:'AOSMM',user:'aosmm_app',password,
        connectionTimeout:3000,requestTimeout:4000,
        pool:{max:3,min:0,idleTimeoutMillis:10000},
        options:{encrypt:true,trustServerCertificate:true,appName:'AOSMM'}
    };
}

export function createDatabase(config = databaseConfig()) {
    if (!config) return { status:async()=> 'not_configured', close:async()=>{} };
    const prisma = new PrismaClient({adapter:new PrismaMssql(config),log:[]});
    // Only a real query establishes a connected state; no fabricated readiness.
    // The installer additionally verifies permissions, migration and reference rows.
    let inFlight;
    async function check(){
        try {
            const details = await prisma.$queryRaw`SELECT DB_NAME() AS databaseName`;
            const rows = await prisma.socialPlatform.findMany({select:{id:true},orderBy:{id:'asc'}});
            // Auth readiness also verifies the newly granted table and schema when configured.
            if(process.env.AOSMM_AUTH_KEY){await prisma.user.findFirst({select:{id:true,failedLoginCount:true}});await prisma.post.findFirst({select:{id:true,workspaceVersion:true}});const c=await prisma.queueControl.findUnique({where:{id:"global"},select:{id:true}});if(!c)return "schema_not_ready";const slots=await prisma.socialConnection.count();if(slots!==3)return "schema_not_ready";await prisma.publicationDispatch.findFirst({select:{targetId:true}});const analytics=await prisma.analyticsControl.findUnique({where:{id:"global"},select:{id:true}});if(!analytics)return "schema_not_ready";await prisma.analyticsPostSnapshot.findFirst({select:{id:true}});await prisma.analyticsAccountSnapshot.findFirst({select:{id:true}});const automation=await prisma.automationControl.findUnique({where:{id:"global"},select:{id:true}});if(!automation)return "schema_not_ready";await prisma.automationJob.findFirst({select:{eventId:true}});if(!await prisma.aiControl.findUnique({where:{id:"global"},select:{id:true}}))return "schema_not_ready";}
            return details[0]?.databaseName === 'AOSMM' &&
                JSON.stringify(rows.map(r=>r.id))===JSON.stringify(expectedPlatforms) ? 'connected' : 'schema_not_ready';
        } catch {
            // Connection and query errors can contain credentials; expose only a status.
            return 'unavailable';
        }
    }
    return {
        prisma,
        status(){
            if (!inFlight) inFlight=check().finally(()=>{inFlight=undefined;});
            return inFlight;
        },
        close:()=>prisma.$disconnect()
    };
}
