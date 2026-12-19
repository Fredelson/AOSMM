/** Read-only, fixed official provider endpoints. Never follow provider links,
 * retrieve private messages, or convert missing fields to zero. */
import {validToken} from '../social/vault.js';
export const keys=['likes','reactions','comments','shares','reposts','quotes','views','reach','impressions','saves','clicks'];
export const count=value=>Number.isSafeInteger(value)&&value>=0?value:null;
const numericId=/^\d{1,64}$/;
const fbPostId=/^\d{1,64}(?:_\d{1,64})?$/;
export const emptyMetrics=()=>Object.fromEntries(keys.map(k=>[k,null]));
const missing=()=>new Error('Analytics unavailable');
async function limitedJson(response){
    const reader=response.body?.getReader();if(!reader)throw missing();const chunks=[];let size=0;
    try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>65536){await reader.cancel();throw missing();}chunks.push(value);}
        return JSON.parse(Buffer.concat(chunks).toString('utf8'));
    }finally{reader.releaseLock();}
}
/** Only a single provider lifetime value is authoritative. Never sum a
 * time-series or copy an account metric to an individual post. */
export function insight(data,name){
    const matches=Array.isArray(data?.data)?data.data.filter(x=>x?.name===name):[];
    if(matches.length!==1)return null;
    const m=matches[0];if(m.period&&m.period!=='lifetime')return null;
    if(Object.hasOwn(m,'total_value'))return count(m.total_value?.value);
    if(Array.isArray(m.values)&&m.values.length===1)return count(m.values[0]?.value);
    return null;
}
export function createAnalyticsProvider(fetcher=globalThis.fetch){
    async function get(host,path,params,token){
        if(!validToken(token))throw missing();
        const url=new URL('https://'+host+'/'+path);for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);
        const r=await fetcher(url.href,{method:'GET',headers:{Authorization:'Bearer '+token,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(8000)});
        const d=await limitedJson(r);if(!r.ok||d?.error)throw missing();return d;
    }
    return {
        async account(platform,accountId,token){
            if(!numericId.test(accountId))throw missing();
            if(platform==='facebook'){
                const d=await get('graph.facebook.com','v26.0/'+accountId,{fields:'id,followers_count'},token);
                if(d.id!==accountId)throw missing();return count(d.followers_count);
            }
            if(platform==='instagram'){
                const d=await get('graph.instagram.com','v26.0/me',{fields:'id,user_id,followers_count'},token);
                if((d.user_id||d.id)!==accountId)throw missing();return count(d.followers_count);
            }
            if(platform==='threads'){
                const d=await get('graph.threads.net','v1.0/'+accountId+'/threads_insights',{metric:'followers_count'},token);
                return insight(d,'followers_count');
            }
            throw missing();
        },
        async post(platform,accountId,postId,token){
            if(!numericId.test(accountId))throw missing();
            const m=emptyMetrics();
            if(platform==='facebook'&&fbPostId.test(postId)&&postId.startsWith(accountId+'_')){
                const d=await get('graph.facebook.com','v26.0/'+postId,{fields:'id,reactions.limit(0).summary(total_count),comments.limit(0).summary(total_count),shares'},token);
                if(d.id!==postId)throw missing();
                m.reactions=count(d.reactions?.summary?.total_count);m.comments=count(d.comments?.summary?.total_count);m.shares=count(d.shares?.count);
                // Fetch LIKE-specific edge separately; total reactions are not likes.
                try{const l=await get('graph.facebook.com','v26.0/'+postId+'/reactions',{type:'LIKE',limit:'0',summary:'total_count'},token);m.likes=count(l.summary?.total_count);}catch{/* Leave Likes unavailable if permission denied. */}
            }else if(platform==='threads'&&numericId.test(postId)){
                const d=await get('graph.threads.net','v1.0/'+postId+'/insights',{metric:'views,likes,replies,reposts,quotes'},token);
                for(const [k,n] of Object.entries({views:'views',likes:'likes',comments:'replies',reposts:'reposts',quotes:'quotes'}))m[k]=insight(d,n);
            }else throw missing();
            return m;
        }
    };
}
