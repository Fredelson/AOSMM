/** Disposable browser fixture simulates connection metadata; never retains input tokens. */
const key="aosmm-test-social-fixture";
const initial=()=>["facebook","instagram","threads"].map(platformId=>({platformId,status:"DISCONNECTED",version:1,displayName:null,externalAccountId:null,lastCheckedAt:null,publishingPermissionVerified:false}));
export async function socialMock(url,options,user,respond){
    if(!user.roles.includes("ADMINISTRATOR"))return respond(403,null,{message:"Administrator only"});
    const rows=JSON.parse(localStorage.getItem(key)||JSON.stringify(initial()));
    const parts=url.pathname.split("/").filter(Boolean);
    if(parts.length===3)return respond(200,{items:[...rows,...["tiktok","x"].map(platformId=>({platformId,status:"MANUAL_ONLY",publishingPermissionVerified:false}))],externalPublishingEnabled:false});
    const id=parts[3],command=parts[4],row=rows.find(x=>x.platformId===id);
    if(!row)return respond(400,null,{message:"Manual channel"});
    const body=JSON.parse(options.body||"{}");if(row.version!==body.version)return respond(409,null,{message:"Stale"});
    if(command==="connect"){if(!body.accessToken||!body.expectedIdentity)return respond(422,null,{message:"Missing authorization"});row.status="VERIFIED";row.displayName="Fixture business";row.externalAccountId="42";row.lastCheckedAt=new Date().toISOString();}
    if(command==="recheck"){row.status="VERIFIED";row.lastCheckedAt=new Date().toISOString();}
    if(command==="disconnect"){row.status="DISCONNECTED";row.externalAccountId=null;row.displayName=null;row.lastCheckedAt=null;}
    row.version++;localStorage.setItem(key,JSON.stringify(rows));return respond(200,row);
}
