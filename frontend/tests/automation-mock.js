/** Disposable browser test API fixture. Never persist the input key. */
const read=()=>JSON.parse(sessionStorage.getItem("automation-control")||'{"enabled":false,"configured":false,"version":1,"approvalAlerts":true,"publishingAlerts":true,"analyticsAlerts":false,"webhookUrl":"http://127.0.0.1:5678/webhook/aosmm-events"}');
const jobs=()=>JSON.parse(sessionStorage.getItem("automation-jobs")||"[]");
export function automationMock(url,options,user,respond){
    if(!user.roles.includes("ADMINISTRATOR"))return respond(403,null,{code:"FORBIDDEN",message:"Administrator required"});
    const c=read(),path=url.pathname.split("/").at(-1),input=options.body?JSON.parse(options.body):{};
    if(path==="control"){
        if(options.method==="POST"){
            if(input.version!==c.version)return respond(409,null,{code:"CONFLICT",message:"Refresh settings"});
            for(const k of ["enabled","approvalAlerts","publishingAlerts","analyticsAlerts"])c[k]=input[k];
            c.configured=input.clearKey?false:Boolean(input.key||c.configured);c.version++;sessionStorage.setItem("automation-control",JSON.stringify(c));
        }
        return respond(200,c);
    }
    if(path==="test"&&c.enabled){const now=new Date().toISOString(),job={eventId:crypto.randomUUID(),configurationVersion:c.version,action:"AUTOMATION_TEST_REQUESTED",entityType:"AutomationControl",entityId:"global",occurredAt:now,state:"DELIVERED",attempts:1,reason:"ACKNOWLEDGED",createdAt:now,updatedAt:now};sessionStorage.setItem("automation-jobs",JSON.stringify([...jobs(),job]));return respond(201,job);}
    if(path==="jobs"){const rows=jobs(),state=url.searchParams.get("state");return respond(200,{items:rows.filter(j=>state==="all"||j.state===state),counts:{DELIVERED:rows.length},nextCursor:null});}
    return respond(404,null,{code:"NOT_FOUND",message:"Not found"});
}
