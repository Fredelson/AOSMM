/** Fixed local notification transport. No URL supplied by the user, proxy, redirects,
 * or response body logging. A 2xx status alone does not establish delivery. */
import {request} from 'node:http';
export const webhookUrl='http://127.0.0.1:5678/webhook/aosmm-events';
export const validKey=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
export function postLocal(url,{headers,body,signal}){
    return new Promise((resolve,reject)=>{
        // Explicit non-pooled HTTP agent and numeric loopback bypass proxy env/DNS.
        const req=request(url,{method:'POST',headers:{...headers,'Content-Length':Buffer.byteLength(body)},agent:false,signal},res=>{
            let length=0;const chunks=[];
            res.on('data',chunk=>{length+=chunk.length;if(length>8192){req.destroy(Error('Response too large'));return;}chunks.push(chunk);});
            res.on('error',reject);res.on('aborted',()=>reject(Error('Interrupted response')));
            res.on('end',()=>{try{resolve({status:res.statusCode,data:JSON.parse(Buffer.concat(chunks).toString('utf8'))});}catch(e){reject(e);}});
        });
        req.on('error',reject);req.end(body);
    });
}
export function createWebhook(transport=postLocal){
    return async(event,key)=>{
        if(!validKey(key))throw Error('Invalid webhook key');
        const response=await transport(webhookUrl,{method:'POST',headers:{'Content-Type':'application/json','X-AOSMM-Webhook-Key':key,'Idempotency-Key':event.eventId},body:JSON.stringify(event),signal:AbortSignal.timeout(4500)});
        if(!Number.isInteger(response.status)||response.status<200||response.status>=300||response.data?.accepted!==true||response.data?.eventId!==event.eventId)throw Error('Acknowledgement not verified');
    };
}
