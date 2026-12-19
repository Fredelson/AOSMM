/** Fixed official provider writes; one externally visible request, no retries.
 * A successful response must contain a provider post ID. Any other outcome
 * is ambiguous and must not be resent automatically. */
import {validToken} from '../social/vault.js';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
export const MAX_PHOTO=4*1024*1024;
const id=/^\d{1,32}$/;
const postId=/^\d{1,64}(?:_\d{1,64})?$/;
export function directMode(platform,revision,media,caption){
    if(revision.contentType!=='post')return null;
    if(platform==='facebook'){
        if(!media.length&&caption.trim())return 'FACEBOOK_TEXT';
        if(media.length===1&&['image/jpeg','image/png'].includes(media[0].contentType)&&Number(media[0].sizeBytes)>0&&Number(media[0].sizeBytes)<=MAX_PHOTO)return 'FACEBOOK_PHOTO';
    }
    if(platform==='threads'&&!media.length&&caption.trim()&&Array.from(caption).length<=500)return 'THREADS_TEXT';
    return null;
}
export async function verifiedPhoto(storage,asset){
    const opened=await storage.open(asset);
    if(opened.size>MAX_PHOTO||opened.size!==Number(asset.sizeBytes))throw new Error('Media size mismatch');
    const bytes=await readFile(opened.path);
    if(bytes.length!==opened.size||createHash('sha256').update(bytes).digest('hex')!==asset.sha256)throw new Error('Media integrity mismatch');
    return new Blob([bytes],{type:asset.contentType});
}
async function bounded(response){
    const reader=response.body?.getReader();if(!reader)throw Error('Provider response missing');
    const chunks=[];let size=0;
    try{
        while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>65536){await reader.cancel();throw Error('Oversized response');}chunks.push(value);}
        return JSON.parse(Buffer.concat(chunks).toString('utf8'));
    }finally{reader.releaseLock();}
}
export function createPublisher(fetcher=globalThis.fetch){
    return async function publish({mode,accountId,token,caption,photo}){
        if(!id.test(accountId)||!validToken(token))throw Error('Invalid publishing identity');
        let url,body;
        switch(mode){
            case 'FACEBOOK_TEXT':
                url='https://graph.facebook.com/v26.0/'+accountId+'/feed';body=new URLSearchParams({message:caption});break;
            case 'FACEBOOK_PHOTO':
                if(!(photo instanceof Blob)||photo.size>MAX_PHOTO)throw Error('Invalid photo');
                url='https://graph.facebook.com/v26.0/'+accountId+'/photos';body=new FormData();body.set('caption',caption);body.set('published','true');body.set('source',photo,photo.type==='image/png'?'approved.png':'approved.jpg');break;
            case 'THREADS_TEXT':
                url='https://graph.threads.net/v1.0/'+accountId+'/threads';body=new URLSearchParams({media_type:'TEXT',text:caption,auto_publish_text:'true'});break;
            default:throw Error('Unsupported publishing mode');
        }
        const r=await fetcher(url,{method:'POST',headers:{Authorization:'Bearer '+token,Accept:'application/json'},body,redirect:'error',signal:AbortSignal.timeout(15000)});
        const data=await bounded(r),external=mode==='FACEBOOK_PHOTO'?data?.post_id:data?.id;
        if(!r.ok||data?.error||typeof external!=='string'||!postId.test(external))throw Error('Publication outcome not confirmed');
        return external;
    };
}
