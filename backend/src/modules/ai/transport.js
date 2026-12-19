/** Fixed native HTTP transport: no user-selected host, proxy, redirects or cloud API.
 * The operator must run a trusted Ollama daemon with cloud features disabled. */
import {request} from 'node:http';
import {AuthError} from '../auth/service.js';
export const unavailable=()=>new AuthError(503,'AI_UNAVAILABLE','Local Ollama is unavailable or returned an invalid response. Check the local service and model.');
export const validModel=name=>typeof name==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}:[A-Za-z0-9][A-Za-z0-9_.-]{0,39}$/.test(name)&&!/(cloud|remote)/i.test(name);
export function localModels(result){
    if(!Array.isArray(result?.models)||result.models.length>1000)throw unavailable();
    return [...new Set(result.models.filter(m=>m&&validModel(m.name)&&typeof m.digest==='string'&&/^(sha256:)?[a-f0-9]{64}$/i.test(m.digest)&&Number.isSafeInteger(m.size)&&m.size>0&&!m.remote_host&&!m.remote_model).map(m=>m.name))].sort();
}
export function ollamaCall(path,body){
    if(!['/api/tags','/api/generate'].includes(path))throw unavailable();
    const data=body===undefined?undefined:JSON.stringify(body);
    return new Promise((resolve,reject)=>{
        const fail=()=>reject(unavailable());
        const req=request({hostname:'127.0.0.1',port:11434,path,method:data?'POST':'GET',agent:false,headers:data?{'Content-Type':'application/json','Content-Length':Buffer.byteLength(data)}:{}},res=>{
            if(res.statusCode!==200){res.destroy();fail();return;}
            let bytes=0;const chunks=[];
            res.on('data',chunk=>{bytes+=chunk.length;if(bytes>262144){res.destroy();req.destroy();fail();}else chunks.push(chunk);});
            res.on('error',fail);
            res.on('aborted',fail);
            res.on('end',()=>{try{resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));}catch{fail();}});
        });
        const timer=setTimeout(()=>{req.destroy();fail();},data?90000:3000);
        req.once('close',()=>clearTimeout(timer));req.on('error',fail);req.end(data);
    });
}
