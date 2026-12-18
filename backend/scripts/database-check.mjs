/** Real SQL Server diagnostic, run on the user's configured PC after migration. */
import assert from 'node:assert/strict';
import { createDatabase, databaseConfig, expectedPlatforms } from '../src/database/client.js';
import { startServer } from '../src/http/server.js';
import { readConfig } from '../src/config/environment.js';
const config = databaseConfig();
if (!config) { console.error('Database credentials not configured.'); process.exit(1); }
let database, runtime;
try {
    database = createDatabase(config);
    assert.equal(await database.status(),'connected');
    console.log('PASS: Prisma live SQL Server query and five platform reference rows.');
    const info = await database.prisma.$queryRaw`
        SELECT DB_NAME() AS databaseName, ORIGINAL_LOGIN() AS loginName,
        CAST(IS_SRVROLEMEMBER('sysadmin') AS int) AS isAdmin,
        CAST(IS_MEMBER('db_owner') AS int) AS isOwner,
        CAST(HAS_PERMS_BY_NAME('dbo.PublicationJob','OBJECT','INSERT') AS int) AS canPublish,
        CAST(HAS_PERMS_BY_NAME('dbo.User','OBJECT','INSERT') AS int) AS canCreateUser,
        CAST(HAS_PERMS_BY_NAME('dbo.SocialPlatform','OBJECT','SELECT') AS int) AS canReadReferences`;
    const row=info[0];
    assert.equal(row.databaseName,'AOSMM');
    assert.equal(row.loginName,'aosmm_app');
    assert.equal(Number(row.isAdmin),0);
    assert.equal(Number(row.isOwner),0);
    // App account has no INSERT privilege; SQL may return NULL for an invisible object.
    assert.equal(Number(row.canPublish),0);
    assert.equal(Number(row.canCreateUser),0);
    assert.equal(Number(row.canReadReferences),1);
    assert.equal(await database.prisma.socialPlatform.count(),expectedPlatforms.length);
    console.log('PASS: Restricted application login; no write, publish, or user creation permissions.');
    runtime=await startServer({config:readConfig({AOSMM_LOG_LEVEL:'silent'}),port:0,databaseStatus:()=>database.status()});
    const response=await fetch(runtime.url+'/api/v1/ready');
    assert.equal(response.status,503);
    const body=await response.json();
    assert.equal(body.data.checks.database,'connected');
    assert.equal(body.data.checks.authentication,'not_implemented');
    assert.equal(body.data.checks.publishing,'disabled');
    console.log('PASS: HTTP readiness reports actual connected DB but blocks unfinished authentication and publishing.');
    console.log('STEP 17 LIVE DATABASE CHECKS PASSED (3/3)');
} catch {
    console.error('STEP 17 LIVE DATABASE CHECKS FAILED. Inspect local database permissions, migration and port.');
    process.exitCode=1;
} finally {
    await runtime?.stop();
    await database?.close();
}
