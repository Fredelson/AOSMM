/** Browser-only fixture: simulates the analytics API without network or real records. */
const keys=["likes","reactions","comments","shares","reposts","quotes","views","reach","impressions","saves","clicks"];
const platforms=["facebook","instagram","threads","tiktok","x"];
const get=k=>JSON.parse(sessionStorage.getItem(k)||"[]");
const add=(k,v)=>sessionStorage.setItem(k,JSON.stringify([...get(k),v]));
const target={targetId:"analytics-target",platform:"facebook",title:"Fixture published destination",revisionNumber:1,externalPostId:"diagnostic",receipt:"MANUAL_RECORDED"};
const totals=rows=>Object.fromEntries(keys.map(k=>{const known=rows.filter(r=>r.metrics[k]!==null);return [k,{value:rows.length&&known.length===rows.length?known.reduce((a,r)=>a+r.metrics[k],0):null,available:known.length,total:rows.length}];}));
export function analyticsMock(url,options,user,respond){
    if(!user.roles.includes("ADMINISTRATOR"))return respond(403,null,{code:"FORBIDDEN",message:"Administrator required"});
    const path=url.pathname.split("/").at(-1),q=Object.fromEntries(url.searchParams),input=options.body?JSON.parse(options.body):{};
    const control=JSON.parse(sessionStorage.getItem("analytics-control")||'{"enabled":false,"version":1}');
    if(path==="control"){if(options.method==="POST"){control.enabled=input.enabled;control.version++;sessionStorage.setItem("analytics-control",JSON.stringify(control));}return respond(200,control);}
    if(path==="sync")return respond(200,{saved:0,unavailable:0,skipped:0});
    if(path==="targets")return respond(200,{items:[target],nextCursor:null});
    if(path==="account"){add("analytics-accounts",{...input,platform:input.platformId,source:"MANUAL",id:crypto.randomUUID(),capturedAt:input.measuredAt});return respond(201,{source:"MANUAL"});}
    if(path==="post"){add("analytics-posts",{...target,postId:"fixture",...input,metrics:Object.fromEntries(keys.map(k=>[k,input.metrics[k]??null])),source:"MANUAL",id:crypto.randomUUID(),capturedAt:input.measuredAt,engagement:null,rate:null});return respond(201,{source:"MANUAL"});}
    if(path==="report"){
        const history=get("analytics-posts").filter(x=>x.source===q.source&&(q.platform==="all"||x.platform===q.platform)).reverse();
        const rows=history.filter((x,i)=>history.findIndex(y=>y.targetId===x.targetId)===i),accountHistory=get("analytics-accounts").filter(x=>x.source===q.source&&(q.platform==="all"||x.platform===q.platform));
        const followers=accountHistory.map(x=>({platform:x.platform,accountId:x.accountId,current:x.followers,change:null,points:[x]}));
        return respond(200,{...q,rows,history,accountHistory,followers,campaigns:[],platforms:platforms.map(platform=>{const list=rows.filter(r=>r.platform===platform);return {platform,count:list.length,metrics:totals(list)};}),totals:totals(rows)});
    }
    return respond(404,null,{code:"NOT_FOUND",message:"Not found"});
}
