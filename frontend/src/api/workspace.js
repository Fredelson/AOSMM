/** The shared SQL workspace exchanges metadata, not a whole library of media bytes.
 * Authentication remains in the existing session client; remote media URLs never carry tokens.
 */
import {api,useSession,sessionGeneration,requireSessionGeneration} from '../auth/session';
import {DEFAULT_CONTENT_FORM_VALUES} from '../constants/contentForm';
export const remoteFile=r=>({remote:true,mediaId:r.id,name:r.name,type:r.type,size:r.size,lastModified:r.lastModified,sha256:r.sha256});
export const withFile=r=>({...r,file:remoteFile(r)});
export const withPost=p=>p.archived? p : {...p,values:{...p.values,media:p.values.media.map(remoteFile)}};
async function all(path){
    const records=[];let cursor=null;
    do{
        const result=await api(path+'?limit=100'+(cursor?'&cursor='+encodeURIComponent(cursor):''));
        if(!Array.isArray(result.items))throw Error('Invalid workspace page.');
        records.push(...result.items);
        if(result.nextCursor===cursor&&cursor)throw Error('Invalid page cursor.');
        cursor=result.nextCursor;
    }while(cursor);
    return records;
}
export const listMedia=async()=>(await all('/workspace/media')).map(withFile);
export const listPosts=async()=>(await all('/workspace/posts')).map(withPost);
let uploads=new WeakMap();
let identity=null;
let epoch=0;
const cache=new Map(),inFlight=new Map();
let cacheSize=0,active=0;
const waiters=[];
useSession.subscribe(state=>{
    const next=state.status==='signedIn'&&!state.user?.mustChangePassword?state.user?.id:null;
    if(next!==identity){identity=next;epoch++;uploads=new WeakMap();cache.clear();cacheSize=0;inFlight.clear();}
});
export async function uploadFile(file,displayName){
    if(file?.remote===true)return {id:file.mediaId};
    if(!(file instanceof File))throw Error('Select a valid file before saving.');
    if(!displayName&&uploads.has(file))return uploads.get(file);
    const task=api('/workspace/media',{method:'POST',binary:file,headers:{
        'X-AOSMM-Filename':encodeURIComponent(file.name),'X-AOSMM-Mime':file.type||'',
        'X-AOSMM-Last-Modified':String(file.lastModified),...(displayName?{'X-AOSMM-Display-Name':encodeURIComponent(displayName)}:{})
    }}).then(result=>result.record).catch(error=>{uploads.delete(file);throw error;});
    uploads.set(file,task);
    return task;
}
export const resetUploadCache=()=>{uploads=new WeakMap();};
async function queued(fn){
    if(active>=3)await new Promise(resolve=>waiters.push(resolve));else active++;
    try{return await fn();}finally{const next=waiters.shift();if(next)next();else active--;}
}
export async function mediaBlob(file){
    if(file instanceof Blob)return file;
    if(!file?.remote||!file.mediaId)throw Error('Invalid media attachment.');
    if(!identity)throw Error('Sign in to access media.');
    const id=file.mediaId,started=epoch;
    if(cache.has(id))return cache.get(id);
    if(inFlight.has(id))return inFlight.get(id);
    const task=queued(async()=>{
        if(started!==epoch)throw Error('Session changed.');
        const blob=await api('/workspace/media/'+encodeURIComponent(id)+'/file',{responseType:'blob'});
        if(started!==epoch||blob.size!==file.size||blob.type!==file.type)throw Error('Media payload does not match its metadata.');
        // A bounded image-only memory cache. Video files are not retained after use.
        if(blob.type.startsWith('image/')&&blob.size<=10*1024*1024){
            while(cacheSize+blob.size>32*1024*1024&&cache.size){const first=cache.keys().next().value;cacheSize-=cache.get(first).size;cache.delete(first);}
            cache.set(id,blob);cacheSize+=blob.size;
        }
        return blob;
    }).finally(()=>{if(inFlight.get(id)===task)inFlight.delete(id);});
    inFlight.set(id,task);
    return task;
}
export async function fieldsFor(values){
    const started=sessionGeneration();
    const v={...DEFAULT_CONTENT_FORM_VALUES,...values};
    const ids=[];
    for(const file of v.media||[]){requireSessionGeneration(started);ids.push((await uploadFile(file)).id);}
    requireSessionGeneration(started);
    if(new Set(ids).size!==ids.length)throw Error('Two selected files contain identical bytes. Remove the duplicate first.');
    return {contentType:v.contentType,title:v.title||'',caption:v.caption||'',campaign:v.campaign||'',expiresOn:v.expiresOn||'',
        platformCaptions:v.platformCaptions||{},platforms:v.platforms||[],scheduleMode:v.scheduleMode||'later',
        scheduleDate:v.scheduleDate||'',scheduleTime:v.scheduleTime||'',timezone:'Asia/Dubai',mediaIds:ids};
}
const editKeys=['contentType','title','caption','campaign','expiresOn','platformCaptions','platforms','scheduleMode','scheduleDate','scheduleTime','timezone'];
export const editFields=v=>Object.fromEntries(editKeys.filter(k=>v?.[k]!==undefined).map(k=>[k,v[k]]));
export const token=p=>({id:p.id,version:p.version});
export async function createSharedPost(values,status,legacy){
    const started=sessionGeneration(),prepared=await fieldsFor(values);requireSessionGeneration(started);
    return withPost(await api('/workspace/posts',{method:'POST',body:{id:crypto.randomUUID(),status,values:prepared,...(legacy?{legacy}:{})}}));
}
