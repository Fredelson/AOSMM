/** Fixed official provider writes; one externally visible request, no retries.
 * A successful response must contain a provider post ID. Any other outcome
 * is ambiguous and must not be resent automatically. */
import {validToken} from '../social/vault.js';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {hostedUrl,hostedMode,videoMode} from './cloudinary.js';
import {MAX_VIDEO} from './video.js';
import {setTimeout as sleep} from 'node:timers/promises';
export class UnpublishedContainerError extends Error {
    constructor(message,guard){super(message);this.guard=guard;}
}
export class VideoOutcomeUnknown extends Error {
    constructor(reference){super('Video publication not confirmed');this.reference=reference;}
}
export const MAX_PHOTO=4*1024*1024;
const id=/^\d{1,32}$/;
const postId=/^\d{1,64}(?:_\d{1,64})?$/;
export function directMode(platform,revision,media,caption,hosted=false){
    if(revision.contentType==='story'||revision.contentType==='reel'){
        // Native story publishing is media-only: never discard approved caption text.
        if(!['facebook','instagram'].includes(platform)||media.length!==1||(platform==='instagram'&&!hosted))return null;
        const m=media[0],size=Number(m.sizeBytes),prefix=platform==='facebook'?'FACEBOOK':'INSTAGRAM';
        if(!Number.isSafeInteger(size)||size<1)return null;
        const image=['image/jpeg','image/png'].includes(m.contentType)&&size<=MAX_PHOTO;
        const video=m.contentType==='video/mp4'&&size<=MAX_VIDEO;
        if(revision.contentType==='story'&&!caption.trim())return image?prefix+'_PHOTO_STORY':video?prefix+'_VIDEO_STORY':null;
        if(revision.contentType==='reel'&&video&&Array.from(caption).length<=(platform==='instagram'?2200:5000))return prefix+'_REEL';
        return null;
    }
    if(revision.contentType!=='post')return null;
    if(platform==='facebook'){
        if(!media.length&&caption.trim())return 'FACEBOOK_TEXT';
        if(media.length===1&&['image/jpeg','image/png'].includes(media[0].contentType)&&Number(media[0].sizeBytes)>0&&Number(media[0].sizeBytes)<=MAX_PHOTO)return 'FACEBOOK_PHOTO';
    }
    if(hosted&&media.length===1&&['image/jpeg','image/png'].includes(media[0].contentType)&&Number(media[0].sizeBytes)>0&&Number(media[0].sizeBytes)<=MAX_PHOTO){
        if(platform==='instagram'&&Array.from(caption).length<=2200)return 'INSTAGRAM_PHOTO';
        if(platform==='threads'&&Array.from(caption).length<=500)return 'THREADS_PHOTO';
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
export function createPublisher(fetcher=globalThis.fetch,wait=sleep){
    return async function publish({mode,accountId,token,caption,photo,hosted,beforeVisible=async()=>{}}){
        if(!id.test(accountId)||!validToken(token))throw Error('Invalid publishing identity');
        let url,body;
        if((mode.endsWith('_STORY'))&&caption.trim())throw new UnpublishedContainerError('Story cannot publish separate caption');
        if(hostedMode(mode)){
            const video=videoMode(mode),story=mode==='INSTAGRAM_PHOTO_STORY'||mode==='INSTAGRAM_VIDEO_STORY';
            if(!hosted||!hostedUrl(hosted.url,hosted.cloud,video?'video':'image'))throw new UnpublishedContainerError('Invalid hosted media');
            const instagram=mode.startsWith('INSTAGRAM_'),base=instagram?'https://graph.facebook.com/v27.0/':'https://graph.threads.net/v1.0/';
            const headers={Authorization:'Bearer '+token,Accept:'application/json'};
            // Threads can take longer to ingest the public image than Instagram.
            // Keep the preparation deadline bounded inside the existing 120s worker transaction.
            const deadline=AbortSignal.timeout(instagram?45000:90000);
            async function call(path,method,body,signal=deadline){
                const r=await fetcher(base+path,{method,headers,body,redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(!instagram&&method==="POST"&&path.endsWith("/threads")?30000:8000)])});
                const data=await bounded(r);
                if(!r.ok||data?.error){
                    if(!instagram){
                        console.error('[THREADS API ERROR]', {
                            httpStatus: r.status,
                            method,
                            operation: path.split('?')[0].split('/').pop(),
                            code: Number(data?.error?.code) || null,
                            subcode: Number(data?.error?.error_subcode) || null,
                            type: /^[a-zA-Z0-9_]+$/.test(data?.error?.type || '') ? data.error.type : null
                        });
                    }
                    throw Error('Meta response not confirmed');
                }
                return data;
            }
            let container,unexpectedlyPublished=false,reason='THREADS_CONTAINER_CREATE_FAILED';
            try{
                const params=instagram?(story?{media_type:'STORIES',[video?'video_url':'image_url']:hosted.url}:
                    video?{media_type:'REELS',video_url:hosted.url,caption,share_to_feed:'false'}:{image_url:hosted.url,caption}):
                    {media_type:'IMAGE',image_url:hosted.url,text:caption};
                const data=await call(accountId+(instagram?'/media':'/threads'),'POST',new URLSearchParams(params));
                if(typeof data.id!=='string'||!/^\d{1,64}$/.test(data.id))throw Error('Invalid container ID');
                container=data.id;
                // Only a FINISHED container is published. Polls are bounded read-only requests.
                let finished=false;
                for(let attempt=0;attempt<(video?8:5);attempt++){
                    if(attempt){
                        reason='THREADS_MEDIA_PROCESSING_TIMEOUT';
                        await wait(instagram?(video?4000:3000):10000,undefined,{signal:deadline});
                    }
                    reason='THREADS_STATUS_CHECK_FAILED';
                    const status=await call(container+(instagram?'?fields=status_code':'?fields=status'),'GET');
                    const state=instagram?status.status_code:status.status;
                    if(state==='FINISHED'){finished=true;break;}
                    if(!instagram&&state==='PUBLISHED'){unexpectedlyPublished=true;break;}
                    reason=state==='IN_PROGRESS'?'THREADS_MEDIA_PROCESSING_TIMEOUT':
                        state==='ERROR'?'THREADS_MEDIA_PROCESSING_ERROR':
                        state==='EXPIRED'?'THREADS_CONTAINER_EXPIRED':'THREADS_STATUS_NOT_CONFIRMED';
                    if(state!=='IN_PROGRESS')break;
                }
                if(!finished&&!unexpectedlyPublished)throw Error('Container not ready');
            }catch(error){
                if(!instagram){
                    console.error('[THREADS EXECUTION ERROR]', {
                        reason,
                        errorName: error?.name,
                        timeout: error?.name === 'TimeoutError',
                        invalidContainerId: error?.message === 'Invalid container ID'
                    });
                }
                throw new UnpublishedContainerError('Media container not confirmed ready',instagram?undefined:reason);
            }
            // Unexpected PUBLISHED status is ambiguous: preserve the durable claim
            // and never permit an automatic resend or delete hosted reconciliation media.
            if(unexpectedlyPublished)throw Error('Container unexpectedly reported published');
            // The only visible provider write. Never automatically replay this call.
            await beforeVisible();
            const result=await call(accountId+(instagram?'/media_publish':'/threads_publish'),'POST',new URLSearchParams({creation_id:container}),
                instagram?deadline:AbortSignal.timeout(8000));
            if(typeof result.id!=='string'||!postId.test(result.id))throw Error('Publication outcome not confirmed');
            return result.id;
        }
        if(mode==='FACEBOOK_PHOTO_STORY'){
            if(!(photo instanceof Blob)||photo.size<1||photo.size>MAX_PHOTO||!['image/jpeg','image/png'].includes(photo.type))throw new UnpublishedContainerError('Invalid story image');
            const base='https://graph.facebook.com/v27.0/',headers={Authorization:'Bearer '+token,Accept:'application/json'};
            async function call(edge,body){
                const r=await fetcher(base+accountId+edge,{method:'POST',headers,body,redirect:'error',signal:AbortSignal.timeout(15000)});
                const data=await bounded(r);if(!r.ok||data?.error)throw Error('Facebook story response not confirmed');return data;
            }
            let photoId;
            try{
                const form=new FormData();form.set('published','false');form.set('source',photo,photo.type==='image/png'?'approved.png':'approved.jpg');
                const result=await call('/photos',form);if(typeof result.id!=='string'||!/^\d{1,64}$/.test(result.id))throw Error('Invalid staged photo ID');
                photoId=result.id;
            }catch{throw new UnpublishedContainerError('Unpublished story photo not ready');}
            // Exactly one visible write; a timeout or malformed success is ambiguous.
            await beforeVisible();
            const result=await call('/photo_stories',new URLSearchParams({photo_id:photoId}));
            if(result.success!==true||typeof result.post_id!=='string'||!postId.test(result.post_id))throw Error('Story publication not confirmed');
            return result.post_id;
        }
        if(mode==='FACEBOOK_VIDEO_STORY'||mode==='FACEBOOK_REEL'){
            if(!(photo instanceof Blob)||photo.type!=='video/mp4'||photo.size<1||photo.size>MAX_VIDEO)throw new UnpublishedContainerError('Invalid approved video');
            const reel=mode==='FACEBOOK_REEL',version='v27.0',base='https://graph.facebook.com/'+version+'/',edge=accountId+(reel?'/video_reels':'/video_stories');
            const headers={Authorization:'Bearer '+token,Accept:'application/json'},deadline=AbortSignal.timeout(65000);
            async function call(path,method,body){
                const r=await fetcher(base+path,{method,headers,body,redirect:'error',signal:AbortSignal.any([deadline,AbortSignal.timeout(10000)])});
                const data=await bounded(r);if(!r.ok||data?.error)throw Error('Facebook video response not confirmed');return data;
            }
            let videoId;
            try{
                const start=await call(edge,'POST',new URLSearchParams({upload_phase:'start'}));
                if(typeof start.video_id!=='string'||!/^\d{1,64}$/.test(start.video_id))throw Error('Invalid video ID');
                videoId=start.video_id;
                // Never forward the Page token or approved file to a caller-specified host.
                const uploadUrl='https://rupload.facebook.com/video-upload/'+version+'/'+videoId;
                if(start.upload_url!==uploadUrl)throw Error('Unexpected video upload URL');
                const uploaded=await fetcher(uploadUrl,{method:'POST',headers:{Authorization:'OAuth '+token,Accept:'application/json','Content-Type':'application/octet-stream',offset:'0',file_size:String(photo.size)},body:photo,redirect:'error',signal:AbortSignal.any([deadline,AbortSignal.timeout(25000)])});
                const result=await bounded(uploaded);if(!uploaded.ok||result?.error||result.success!==true)throw Error('Video upload not confirmed');
            }catch{throw new UnpublishedContainerError('Unpublished video upload not confirmed');}
            await beforeVisible();
            try{
                const body=new URLSearchParams({upload_phase:'finish',video_id:videoId,...(reel?{video_state:'PUBLISHED',description:caption}:{})});
                const finished=await call(edge,'POST',body);
                if(finished.success!==true)throw Error('Publish operation not accepted');
                // Accepted is not the same as published. Check the known video.
                for(let attempt=0;attempt<8;attempt++){
                    if(attempt)await wait(3000,undefined,{signal:deadline});
                    const detail=await call(videoId+'?fields=status','GET');
                    if(detail.id!==videoId)throw Error('Unexpected video status identity');
                    const status=detail.status;
                    if(status?.publishing_phase?.publish_status==='published')return videoId;
                    if(['error','expired','upload_failed'].includes(status?.video_status)||status?.publishing_phase?.publish_status==='error')break;
                }
                throw Error('Publication status not confirmed');
            }catch{throw new VideoOutcomeUnknown(videoId);}
        }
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
        await beforeVisible();
        const r=await fetcher(url,{method:'POST',headers:{Authorization:'Bearer '+token,Accept:'application/json'},body,redirect:'error',signal:AbortSignal.timeout(15000)});
        const data=await bounded(r),external=mode==='FACEBOOK_PHOTO'?data?.post_id:data?.id;
        if(!r.ok||data?.error||typeof external!=='string'||!postId.test(external))throw Error('Publication outcome not confirmed');
        return external;
    };
}


