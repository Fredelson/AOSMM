/** Every AI endpoint is authenticated. Only administrators change settings. */
import {Router} from 'express';
import {success,failure} from '../../http/responses.js';
import {AuthError,admin,forbidden} from '../auth/service.js';
import {parse} from '../workspace/validation.js';
import {controlSchema,generateSchema} from './service.js';
export function aiRoutes(service,auth,config,databaseStatus){
    const router=Router({caseSensitive:true,strict:true});
    router.use(async(req,res,next)=>{
        if(!['GET','HEAD','OPTIONS'].includes(req.method)&&(!config.origins.includes(req.get('Origin'))||req.get('X-AOSMM-Request')!=='1'))return failure(req,res,403,'CSRF_BLOCKED','Request origin or security header is invalid.');
        const match=/^Bearer ([A-Za-z0-9._-]{20,4096})$/.exec(req.get('Authorization')||'');
        req.auth=await auth.authenticate(match?.[1]);
        if(req.auth.user.mustChangePassword)return failure(req,res,403,'PASSWORD_CHANGE_REQUIRED','Change your temporary password first.');
        next();
    });
    router.get('/status',async(req,res)=>success(req,res,await service.status(req.auth)));
    router.get('/models',async(req,res)=>success(req,res,await service.list(req.auth)));
    router.post('/control',async(req,res)=>success(req,res,await service.configure(req.auth,parse(controlSchema,req.body))));
    router.post('/generate',async(req,res)=>success(req,res,await service.generate(req.auth,parse(generateSchema,req.body))));
    router.get('/operational-status',async(req,res)=>{
        if(!admin(req.auth.user))throw forbidden();
        const ai=await service.status(req.auth);
        const database=await databaseStatus();
        return success(req,res,{database,localCoreReady:database==='connected',aiEnabled:ai.enabled,approvalRequired:true,automaticPublishingEnabled:false,publicDeploymentReady:false});
    });
    router.use((error,req,res,next)=>error instanceof AuthError&&!res.headersSent?failure(req,res,error.status,error.code,error.message):next(error));
    return router;
}
