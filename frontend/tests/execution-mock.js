/** Disposable browser fixture; never calls provider or actual database. */
import {readPosts} from '../src/utils/postDatabase';
export async function executionMock(url,options,user,respond){
    if(!user.roles.includes("ADMINISTRATOR"))return respond(403,null,{message:"Administrator only"});
    const [,target,action]=url.pathname.split("/execution/")[1]?["",...url.pathname.split("/execution/")[1].split("/")]:[];
    const p=(await readPosts()).find(p=>p.values.platforms.some(platform=>p.id+platform===target));
    if(!p)return respond(404,null,{message:"Missing target"});
    const platformId=p.values.platforms.find(platform=>p.id+platform===target);
    const key="aosmm-test-execution-"+target;
    let dispatch=JSON.parse(localStorage.getItem(key)||"null");
    const now=new Date().toISOString(),caption=p.values.platformCaptions?.[platformId]||p.values.caption||"";
    if(action){
        const body=JSON.parse(options.body);
        if(body.version!==(dispatch?.version??0))return respond(409,null,{message:"Stale version"});
        if(action==="manual")dispatch={state:"MANUAL",version:1,reason:"MANUAL_HANDOFF",updatedAt:now};
        else if(action==="manual-receipt")dispatch={state:"MANUAL_RECORDED",version:2,reason:"ADMIN_REPORTED_NOT_VERIFIED",externalPostId:body.reference,updatedAt:now};
        else if(action==="authorize")dispatch={state:"ARMED",version:1,reason:"ADMIN_AUTHORIZED",updatedAt:now};
        else if(action==="cancel")dispatch={state:"CANCELLED",version:2,reason:"ADMIN_CANCELLED",updatedAt:now};
        localStorage.setItem(key,JSON.stringify(dispatch));
    }
    return respond(200,{targetId:target,platformId,title:p.values.title,caption,dueAt:p.scheduledAt||now,expiresAt:null,manualDue:!p.scheduledAt||p.scheduledAt<=now,media:[],guard:null,mode:platformId==="facebook"?"FACEBOOK_TEXT":null,connection:platformId==="facebook"?{accountId:"42",displayName:"Fixture business",version:1,status:"VERIFIED"}:null,dispatch});
}
