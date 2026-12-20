/** Server-side temporary hosted media preparation. No credentials or URLs enter workspace records. */
import {MAX_VIDEO} from './video.js';
const folder='aosmm-publishing';
const limit=20; // leave five credits of headroom; Cloudinary usage reports can lag
const validId=/^aosmm-[a-f0-9-]{36}-\d{1,10}$/;
export class CloudinaryGuardError extends Error {
    constructor(reason){super(reason);this.reason=reason;}
}
export function cloudinaryConfig(env=process.env){
    if(env.AOSMM_CLOUDINARY_ENABLED!=='true')return null;
    const cloud=env.AOSMM_CLOUDINARY_CLOUD_NAME,key=env.AOSMM_CLOUDINARY_API_KEY,secret=env.AOSMM_CLOUDINARY_API_SECRET;
    if(!/^[a-z0-9_-]{1,64}$/.test(cloud||'')||!/^\d{5,32}$/.test(key||'')||! /^[A-Za-z0-9_-]{12,128}$/.test(secret||''))return null;
    return {cloud,key,secret};
}
export function hostedMode(mode){return ['INSTAGRAM_PHOTO','THREADS_PHOTO','INSTAGRAM_PHOTO_STORY','INSTAGRAM_VIDEO_STORY','INSTAGRAM_REEL'].includes(mode);}
export function videoMode(mode){return ['FACEBOOK_VIDEO_STORY','FACEBOOK_REEL','INSTAGRAM_VIDEO_STORY','INSTAGRAM_REEL'].includes(mode);}
export function hostedUrl(value,cloud,resourceType='image'){
    if(!['image','video'].includes(resourceType))return false;
    const ext=resourceType==='video'?'.mp4':'.jpg';
    const validName=name=>name.endsWith(ext)&&validId.test(name.slice(0,-ext.length));
    if(typeof value!=='string'||value.length>500)return false;
    try{
        const u=new URL(value);
        if(u.origin!=='https://res.cloudinary.com'||u.username||u.password||u.search||u.hash)return false;
        const parts=u.pathname.split('/');
        return parts[1]===cloud&&parts[2]===resourceType&&parts[3]==='upload'&&/^v\d+$/.test(parts[4])&&
            ((parts.length===6&&validName(parts[5]))||
             (parts.length===7&&parts[5]===folder&&validName(parts[6])));
    }catch{return false;}
}
async function json(response){
    const reader=response.body?.getReader();if(!reader)throw Error('Missing response');
    const chunks=[];let size=0;
    try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>65536){await reader.cancel();throw Error('Oversized response');}chunks.push(value);}
        const data=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!response.ok||data?.error)throw Error('Cloudinary request failed');return data;
    }finally{reader.releaseLock();}
}
export function createCloudinary(config=cloudinaryConfig(),fetcher=globalThis.fetch){
    if(!config)return null;
    const {cloud,key,secret}=config,base='https://api.cloudinary.com/v1_1/'+cloud;
    const headers={Authorization:'Basic '+Buffer.from(key+':'+secret).toString('base64'),Accept:'application/json'};
    async function request(path,method='GET',body,timeout=8000){
        return json(await fetcher(base+path,{method,headers,body,redirect:'error',signal:AbortSignal.timeout(timeout)}));
    }
    async function upload(photo,publicId,mode='INSTAGRAM_PHOTO'){
        const video=videoMode(mode),resourceType=video?'video':'image',format=video?'mp4':'jpg';
        const validTypes=video?['video/mp4']:['image/jpeg','image/png'];
        if(!(photo instanceof Blob)||!validTypes.includes(photo.type)||photo.size<=0||photo.size>(video?MAX_VIDEO:4*1024*1024)||!validId.test(publicId)||!hostedMode(mode))throw new CloudinaryGuardError('MEDIA_INTEGRITY_FAILED');
        const usage=await request('/usage');
        if(usage.plan!=='Free'||typeof usage.credits?.usage!=='number'||!Number.isFinite(usage.credits.usage)||usage.credits.usage<0||
            usage.credits.limit!==25||usage.credits.usage>=limit)throw new CloudinaryGuardError('CLOUDINARY_QUOTA_GUARD');
        const body=new FormData();
        body.set('file',photo,video?'approved.mp4':photo.type==='image/png'?'approved.png':'approved.jpg');
        body.set('asset_folder',folder);
        body.set('public_id',publicId);
        body.set('overwrite','false');
        body.set('format',format);
        // Images preserve the full approved artwork; validated MP4 is not transformed.
        if(!video)body.set('transformation',mode==='INSTAGRAM_PHOTO_STORY'?'c_pad,w_1080,h_1920,b_white,q_auto:good':'c_pad,w_1080,h_1350,b_white,q_auto:good');
        const data=await request('/'+resourceType+'/upload','POST',body,video?25000:15000);
        if(![publicId,folder+'/'+publicId].includes(data.public_id)||data.format!==format||(video&&data.resource_type!=='video')||!hostedUrl(data.secure_url,cloud,resourceType)||
            !new URL(data.secure_url).pathname.endsWith('/'+data.public_id+'.'+format)||
            !Number.isFinite(data.bytes)||data.bytes<=0||data.bytes>(video?MAX_VIDEO:4*1024*1024))throw Error('Cloudinary asset not confirmed');
        return {publicId:data.public_id,url:data.secure_url,cloud,...(video?{resourceType}: {})};
    }
    async function destroy(publicId,resourceType='image'){
        if(!['image','video'].includes(resourceType))throw Error('Invalid resource type');
        if(!validId.test(publicId)&&!(publicId.startsWith(folder+'/')&&validId.test(publicId.slice(folder.length+1))))throw Error('Invalid cleanup asset');
        const body=new URLSearchParams({public_id:publicId,invalidate:'true'});
        const data=await request('/'+resourceType+'/destroy','POST',body);
        if(!['ok','not found'].includes(data.result))throw Error('Cleanup not confirmed');
    }
    return {upload,destroy};
}
