/** Browser integration fixture only; production queue state lives in SQL. */
import {readPosts} from '../src/utils/postDatabase';
export async function queueMock(url,options,user,respond){
    if(!user.roles.includes('ADMINISTRATOR'))return respond(403,null,{message:'Administrator only'});
    const key='aosmm-test-queue-control',control=JSON.parse(localStorage.getItem(key)||'{"paused":false,"version":1}');
    const now=new Date().toISOString();
    if(url.pathname.endsWith('/control')){
        const body=JSON.parse(options.body);if(body.version!==control.version)return respond(409,null,{message:'Stale control'});
        control.paused=body.paused;control.version++;localStorage.setItem(key,JSON.stringify(control));return respond(200,control);
    }
    if(url.pathname.endsWith('/reconcile'))return respond(200,{scanned:1,changes:0,more:false,lastTickAt:now});
    const posts=await readPosts();
    return respond(200,{control:{...control,lastTickAt:now,scanInProgress:false},serverTime:now,nextCursor:null,externalPublishingEnabled:false,
        items:posts.filter(p=>['approved','scheduled'].includes(p.status)).flatMap(p=>(p.values.platforms||[]).map(platformId=>({id:p.id+platformId,postId:p.id,title:p.values.title,platformId,revisionNumber:1,dueAt:p.scheduledAt||now,state:control.paused?'PAUSED':platformId==='x'?'MANUAL_REQUIRED':'DUE'})))});
}
