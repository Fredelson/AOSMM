/** Provider reads only. No redirects, caller-specified URL, token in query
 * string, paid endpoint, external posting, refresh, or raw error disclosure. */
import {AuthError} from '../auth/service.js';
import {validToken} from './vault.js';
export const META_PLATFORMS=Object.freeze(['facebook','instagram','threads']);
export const MANUAL_PLATFORMS=Object.freeze(['tiktok','x']);
const targets=Object.freeze({
    facebook:'https://graph.facebook.com/v26.0/me?fields=id,name,category',
    instagram:'https://graph.instagram.com/v26.0/me?fields=user_id,id,username',
    threads:'https://graph.threads.net/v1.0/me?fields=id,username'
});
export function supported(platform){return META_PLATFORMS.includes(platform);}
const remote=(code,message,status=502)=>new AuthError(status,code,message);
const invalid=()=>remote('SOCIAL_REAUTHORIZE','The provider did not accept the credential or required identity permission. Generate a new authorized token.',422);
const unavailable=()=>remote('SOCIAL_UNAVAILABLE','The provider could not be reached or returned an unexpected response. Try again later.');
const identifier=x=>typeof x==='string'&&/^\d{1,32}$/.test(x)?x:null;
const label=x=>typeof x==='string'&&x.trim()&&x.length<=180&&!Array.from(x).some(c=>c.charCodeAt(0)<32||c.charCodeAt(0)===127)?x.trim():null;
export function expectedMatches(platform,expected,identity){
    return platform==='facebook'?expected===identity.externalAccountId:
        expected.replace(/^@/,'').toLowerCase()===identity.displayName.replace(/^@/,'').toLowerCase();
}
async function boundedJson(response){
    const reader=response.body?.getReader();if(!reader)throw unavailable();
    const chunks=[];let size=0;
    try{
        while(true){
            const {done,value}=await reader.read();if(done)break;
            size+=value.byteLength;if(size>65536){await reader.cancel();throw unavailable();}
            chunks.push(value);
        }
        return JSON.parse(Buffer.concat(chunks).toString('utf8'));
    }catch{throw unavailable();}
    finally{reader.releaseLock();}
}
export function createProvider(fetcher=globalThis.fetch){
    return async function verify(platform,token){
        if(!supported(platform)||!validToken(token))throw new AuthError(400,'SOCIAL_INVALID_INPUT','Choose a supported Meta platform and a valid access token.');
        let response,body;
        try{
            response=await fetcher(targets[platform],{method:'GET',headers:{Authorization:'Bearer '+token,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(8000)});
            if(response.status===401||response.status===403){await response.body?.cancel();throw invalid();}
            body=await boundedJson(response);
        }catch(error){if(error instanceof AuthError)throw error;throw unavailable();}
        if(body?.error&&[102,190,10,200].includes(Number(body.error.code)))throw invalid();
        if(!response.ok||body?.error)throw unavailable();
        const id=identifier(platform==='instagram'?(body?.user_id||body?.id):body?.id);
        const name=label(platform==='facebook'?body?.name:body?.username);
        // Page-only category prevents a normal personal-profile token from being linked.
        if(!id||!name||name.includes(token)||(platform==='facebook'&&!label(body?.category))||
            (platform!=='facebook'&&!/^[A-Za-z0-9._]{1,100}$/.test(name)))throw invalid();
        return {externalAccountId:id,displayName:platform==='facebook'?name:'@'+name};
    };
}
