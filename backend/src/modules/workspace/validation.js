/** Server-owned planning validation; browser data never grants approval authority. */
import {z} from 'zod';
import {AuthError} from '../auth/service.js';
export const invalid=message=>new AuthError(400,'VALIDATION_ERROR',message);
export const conflict=message=>new AuthError(409,'CONFLICT',message);
export const forbidden=()=>new AuthError(403,'FORBIDDEN','You may only modify your own records, unless you are an administrator.');
export const notFound=()=>new AuthError(404,'NOT_FOUND','Workspace record not found.');
export const uuid=z.uuid();
export const platforms=['facebook','instagram','tiktok','threads','x'];
const limits={facebook:5000,instagram:2200,tiktok:2200,threads:500,x:280};
const platform=z.enum(platforms);
const date=z.string().max(10).regex(/^(?:|\d{4}-\d{2}-\d{2})$/);
const time=z.string().max(5).regex(/^(?:|(?:[01]\d|2[0-3]):[0-5]\d)$/);
export const fields=z.object({
    contentType:z.enum(['post','story','reel']),title:z.string().max(100).trim(),caption:z.string().max(5000),
    campaign:z.string().max(100).trim().default(''),expiresOn:date.default(''),
    platformCaptions:z.partialRecord(platform,z.string().max(5000)).default({}),
    mediaIds:z.array(uuid).max(10),platforms:z.array(platform).max(5),
    scheduleMode:z.enum(['later','afterApproval']),scheduleDate:date,scheduleTime:time,timezone:z.literal('Asia/Dubai')
}).strict();
export const editFields=fields.omit({mediaIds:true}).partial().strict();
export const item=z.object({id:uuid,version:z.number().int().positive()}).strict();
export const parse=(schema,raw)=>{
    const result=schema.safeParse(raw);
    if(!result.success)throw invalid('Check submitted fields, file identifiers, dates and schedule.');
    return result.data;
};
export const today=now=>new Date(now+14400000).toISOString().slice(0,10);
export function scheduleInstant(date,time){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))return null;
    const ms=Date.parse(date+'T'+time+':00+04:00');
    return Number.isFinite(ms)&&new Date(ms+14400000).toISOString().slice(0,16)===date+'T'+time?ms:null;
}
export const scheduled=v=>v.scheduleMode==='later'?scheduleInstant(v.scheduleDate,v.scheduleTime):null;
export function validateContent(v,media,complete,now=Date.now()){
    if(new Set(v.mediaIds).size!==v.mediaIds.length||new Set(v.platforms).size!==v.platforms.length)throw invalid('Duplicate media or platforms are not allowed.');
    if(media.length!==v.mediaIds.length||media.some(m=>!m.workspaceManaged||m.archivedAt))throw invalid('One or more media files are unavailable.');
    if(v.contentType==='reel'&&(media.length>1||media.some(m=>!m.contentType.startsWith('video/'))))throw invalid('A reel supports one video only.');
    if(v.expiresOn&&scheduleInstant(v.expiresOn,'23:59')===null)throw invalid('Invalid promotion expiry.');
    if(v.scheduleMode==='later'&&v.scheduleDate&&v.scheduleTime&&scheduled(v)===null)throw invalid('Invalid Dubai schedule.');
    // Drafts can be incomplete or contain past dates. Submission/approval cannot.
    if(!complete)return;
    if(!v.title||!v.platforms.length)throw invalid('Title and at least one platform are required.');
    if(v.contentType!=='post'&&!media.length)throw invalid('This content type requires media.');
    if(v.expiresOn&&(v.expiresOn<today(now)||(v.scheduleMode==='later'&&v.scheduleDate>v.expiresOn)))throw invalid('Promotion is expired or scheduled after expiry.');
    if(v.scheduleMode==='later'&&(scheduled(v)===null||scheduled(v)<=now))throw invalid('Choose a future Dubai publishing time.');
    for(const id of v.platforms){
        const caption=v.platformCaptions[id]?.trim()?v.platformCaptions[id]:v.caption;
        if((['instagram','tiktok'].includes(id)&&!media.length)||(id==='tiktok'&&v.contentType==='story')||(['threads','x'].includes(id)&&v.contentType!=='post'))throw invalid('Selected platform does not support this media or content type in AOSMM.');
        if(['threads','x'].includes(id)&&!media.length&&!caption.trim())throw invalid('Add text or media for this platform.');
        if(Array.from(caption).length>limits[id])throw invalid('Platform caption exceeds its local planning limit.');
    }
}
export const imported=z.object({
    sourceId:z.string().min(1).max(180),
    originalStatus:z.string().max(40),
    originalCreatedAt:z.string().max(50).optional(),
    originalUpdatedAt:z.string().max(50).optional(),
    history:z.array(z.object({action:z.string().max(40),at:z.string().max(50),reason:z.string().max(1000).optional(),from:z.string().max(40).optional(),to:z.string().max(40).optional()}).strict()).max(200)
}).strict();
