import test from 'node:test';
import assert from 'node:assert/strict';
import { databaseConfig,createDatabase,expectedPlatforms } from '../src/database/client.js';
import { startServer } from '../src/http/server.js';
import { readConfig } from '../src/config/environment.js';
const valid='Aa1!'+ 'a'.repeat(64);

test('database disabled without a local application credential',async()=>{
    assert.equal(databaseConfig({}),null);
    const db=createDatabase(null);assert.equal(await db.status(),'not_configured');await db.close();
});
test('database config accepts only generated passwords and pins local dedicated instance',()=>{
    const config=databaseConfig({AOSMM_DB_PASSWORD:valid,AOSMM_DB_HOST:'remote.invalid',DATABASE_URL:'sqlserver://remote.invalid'});
    assert.equal(config.server,'127.0.0.1');
    assert.equal(config.port,14330);assert.equal(config.database,'AOSMM');assert.equal(config.user,'aosmm_app');
    assert.equal(config.options.encrypt,true);
    assert.equal(config.password,valid);
    for(const password of ['short','Aa1!;unsafe','Aa1!'+'x'.repeat(64)])assert.throws(()=>databaseConfig({AOSMM_DB_PASSWORD:password}),/Invalid database credential/);
});
for(const status of ['connected','schema_not_ready','unavailable']){
    test('HTTP readiness reflects database '+status+' while blocking publishing',async()=>{
        const server=await startServer({config:readConfig({AOSMM_LOG_LEVEL:'silent'}),port:0,databaseStatus:async()=>status});
        try{
            const response=await fetch(server.url+'/api/v1/ready');
            const body=await response.json();
            assert.equal(response.status,503);
            assert.equal(body.data.checks.database,status);
            assert.equal(body.data.checks.authentication,'not_implemented');
            assert.equal(body.data.checks.publishing,'disabled');
            assert.deepEqual(expectedPlatforms,['facebook','instagram','threads','tiktok','x']);
        }finally{await server.stop();}
    });
}
