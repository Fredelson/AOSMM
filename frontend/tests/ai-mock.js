/** Disposable local model fixture for browser integration only. */
export function aiMock(url,options,user,respond){
    const c=JSON.parse(sessionStorage.getItem("ai-control")||'{"enabled":false,"version":1,"model":null}');
    const path=url.pathname.split("/").at(-1),input=options.body?JSON.parse(options.body):{};
    if(path==="status")return respond(200,c);
    if(path==="generate")return c.enabled?respond(200,{caption:"Local AI integration draft",model:c.model,draftOnly:true}):respond(409,null,{code:"AI_DISABLED",message:"An administrator must enable local AI first."});
    if(!user.roles.includes("ADMINISTRATOR"))return respond(403,null,{code:"FORBIDDEN",message:"Administrator required"});
    if(path==="operational-status")return respond(200,{localCoreReady:true,database:"connected",aiEnabled:c.enabled,approvalRequired:true,publicDeploymentReady:false});
    if(path==="models")return respond(200,{models:["diagnostic:latest"]});
    if(path==="control"&&options.method==="POST"){Object.assign(c,input,{version:c.version+1});sessionStorage.setItem("ai-control",JSON.stringify(c));return respond(200,c);}
    return respond(404,null,{code:"NOT_FOUND",message:"Not found"});
}
