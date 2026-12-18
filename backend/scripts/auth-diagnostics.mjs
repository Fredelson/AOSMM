/** Offline auth boundary diagnostic. Real SQL checks run through Test-Step-18.ps1. */
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {createAuth} from '../src/modules/auth/service.js';
import {startServer} from '../src/http/server.js';
import {readConfig} from '../src/config/environment.js';
const auth=createAuth({},randomBytes(32).toString('hex'));
const runtime=await startServer({config:readConfig({AOSMM_LOG_LEVEL:'silent'}),port:0,auth});
try{
    const get=(path,options)=>fetch(runtime.url+'/api/v1'+path,options);
    assert.equal((await get('/auth/me')).status,401);
    assert.equal((await get('/admin/users')).status,401);
    assert.equal((await get('/auth/login',{method:'POST'})).status,403);
    assert.equal((await get('/auth/register',{method:'POST',headers:{Origin:'http://localhost:5173','X-AOSMM-Request':'1'}})).status,404);
    assert.equal((await get('/publish',{method:'POST',headers:{Origin:'http://localhost:5173','X-AOSMM-Request':'1'}})).status,404);
    console.log('PASS: 5/5 authentication boundary diagnostics (offline).');
}finally{await runtime.stop();}
