/** Browser auth: never store JWTs or refresh credentials in localStorage/IndexedDB. */
import { create } from 'zustand';
const apiBase=`http://${window.location.hostname}:4000/api/v1`;
let accessToken=null;
let refreshTask=null;
let generation=0;
let initialization;
export const useSession=create(()=>({status:'checking',user:null,error:''}));
const publish=(status,user=null,error='')=>useSession.setState({status,user,error});
const clear=()=>{generation++;accessToken=null;publish('signedOut');};
const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('aosmm-auth-v1'):null;
if(channel)channel.onmessage=()=>clear();
// Cookie rotation is serialized across tabs for browsers supporting Web Locks.
const exclusive=fn=>navigator.locks?navigator.locks.request('aosmm-auth-cookie',fn):fn();
async function request(path,{method='GET',body,token,binary,headers={},responseType}={}){
    let response;
    try{
        response=await fetch(apiBase+path,{method,credentials:'include',cache:'no-store',headers:{
            'X-AOSMM-Request':'1',...(body!==undefined?{'Content-Type':'application/json'}:{}),...(binary?{'Content-Type':'application/octet-stream'}:{}),...headers,...(token?{Authorization:'Bearer '+token}:{})
        },...(binary?{body:binary}:body!==undefined?{body:JSON.stringify(body)}:{})});
    }catch{throw new Error('Cannot reach the local AOSMM API. Start the backend and try again.');}
    if(response.ok&&responseType==='blob')return response.blob();
    let payload;
    try{payload=await response.json();}catch{throw Object.assign(new Error('Invalid response from the local API.'),{status:response.status});}
    if(!response.ok||!payload.ok)throw Object.assign(new Error(payload.error?.message||'Request failed.'),{status:response.status,code:payload.error?.code});
    return payload.data;
}
function accept(data){
    accessToken=data.accessToken;
    publish('signedIn',data.user);
    return data;
}
async function refresh(){
    if(!refreshTask){
        const started=generation,previous=useSession.getState().user?.id;
        refreshTask=exclusive(async()=>{
            if(started!==generation)throw Error('Session changed. Sign in again.');
            const data=await request('/auth/refresh',{method:'POST'});
            if(started!==generation||(previous&&data.user.id!==previous)){clear();throw Error('Session changed. Sign in again.');}
            return accept(data);
        }).catch(error=>{if(started===generation)clear();throw error;}).finally(()=>{refreshTask=null;});
    }
    return refreshTask;
}
export function initializeSession(){
    if(sessionStorage.getItem('aosmm.signedout')==='1'){publish('signedOut');return Promise.resolve();}
    if(!initialization)initialization=refresh().catch(error=>{
        if(!error.status)publish('signedOut',null,error.message);
    });
    return initialization;
}
export async function signIn(email,password){
    return exclusive(async()=>{
        const data=await request('/auth/login',{method:'POST',body:{email,password}});
        sessionStorage.removeItem('aosmm.signedout');generation++;channel?.postMessage('changed');return accept(data);
    });
}
export async function signOut(){
    try{return await exclusive(()=>request('/auth/logout',{method:'POST',token:accessToken}));}
    finally{
        // Even if the backend is unreachable, locally lock the workspace. This
        // does not falsely claim that the server-side session was revoked.
        sessionStorage.setItem('aosmm.signedout','1');clear();channel?.postMessage('changed');
    }
}
export const sessionGeneration=()=>generation;
export function requireSessionGeneration(expected){if(expected!==generation||!useSession.getState().user)throw Error("Session changed. Sign in and retry.");}
export async function api(path,options={}){
    const before=useSession.getState().user?.id,started=generation;
    if(!accessToken||!before)throw Error('Sign in to continue.');
    const original=accessToken;
    try{const result=await request(path,{...options,token:original});if(started!==generation)throw Error('Session changed.');return result;}
    catch(error){
        if(error.code!=='AUTH_REQUIRED')throw error;
        if(original===accessToken)await refresh();
        if(useSession.getState().user?.id!==before)throw new Error('Session changed.',{cause:error});
        const result=await request(path,{...options,token:accessToken});
        if(started!==generation)throw Error('Session changed.',{cause:error});
        return result;
    }
}
export async function changePassword(current,next){
    await api('/auth/password',{method:'POST',body:{current,next}});
    sessionStorage.setItem('aosmm.signedout','1');clear();channel?.postMessage('changed');
}
export async function revokeSession(id,current){
    await api('/auth/sessions/'+encodeURIComponent(id),{method:'DELETE'});
    if(current){sessionStorage.setItem('aosmm.signedout','1');clear();channel?.postMessage('changed');}
}
export const isAdmin=user=>Boolean(user?.roles?.includes('ADMINISTRATOR'));
export const adminPaths=new Set(['/automation','/settings','/approval-center','/users','/audit','/publishing-queue','/database-reviews','/import-browser']);
// Check revocation on focus and periodically, without persisting credentials.
export async function checkSession(){
    if(useSession.getState().status!=='signedIn')return;
    const before=generation;
    try{
        const user=await api('/auth/me');
        if(before===generation)publish('signedIn',user);
    }catch(error){
        if(before===generation){clear();publish('signedOut',null,error.message);}
    }
}
const hex=buffer=>Array.from(new Uint8Array(buffer),b=>b.toString(16).padStart(2,'0')).join('');
const sha=async bytes=>hex(await crypto.subtle.digest('SHA-256',bytes));
export async function authorizeLocalReview(posts,action,values){
    // Fingerprint binds the decision to the exact local revision, including ordered media bytes.
    const items=[];
    for(const post of posts){
        const {media=[],...fields}=post.values;
        const files=[];
        for(const file of media)files.push({name:file.name,type:file.type,sha256:await sha(await file.arrayBuffer())});
        const fingerprint=await sha(new TextEncoder().encode(JSON.stringify({updatedAt:post.updatedAt,values:fields,media:files,scheduledAt:post.scheduledAt})));
        items.push({id:post.id,fingerprint,title:fields.title||''});
    }
    return api('/admin/local-decisions',{method:'POST',body:{items,decision:action==='approve'?'APPROVED':'REJECTED',notes:values?.rejectionReason||undefined}});
}
