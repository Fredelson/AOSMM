/** Administrator-only, strict JSON, exact loopback origin and CSRF checks. */
import {Router} from 'express';
import {z} from 'zod';
import {success,failure} from '../../http/responses.js';
import {admin,AuthError} from '../auth/service.js';
import {parse,forbidden} from '../workspace/validation.js';
import {validToken} from './vault.js';
const platform=z.enum(['facebook','instagram','threads']);
const version=z.number().int().positive().max(2147483646);
const connection=z.object({version,expectedIdentity:z.string().trim().min(1).max(100).regex(/^@?[A-Za-z0-9._]+$/),accessToken:z.string().refine(validToken)}).strict();
const change=z.object({version}).strict();
export function socialRoutes(service,auth,config){
    const router=Router({caseSensitive:true,strict:true});
    router.use(async(req,res,next)=>{
        if(!['GET','HEAD','OPTIONS'].includes(req.method)&&(!config.origins.includes(req.get('Origin'))||req.get('X-AOSMM-Request')!=='1'))return failure(req,res,403,'CSRF_BLOCKED','Request origin or security header is invalid.');
        const match=/^Bearer ([A-Za-z0-9._-]{20,4096})$/.exec(req.get('Authorization')||'');
        req.auth=await auth.authenticate(match?.[1]);
        if(req.auth.user.mustChangePassword)return failure(req,res,403,'PASSWORD_CHANGE_REQUIRED','Change your temporary password first.');
        if(!admin(req.auth.user))throw forbidden();next();
    });
    router.get('/',async(req,res)=>success(req,res,await service.list(req.auth)));
    router.post('/:platform/connect',async(req,res)=>success(req,res,await service.connect(req.auth,parse(platform,req.params.platform),parse(connection,req.body))));
    router.post('/:platform/recheck',async(req,res)=>success(req,res,await service.recheck(req.auth,parse(platform,req.params.platform),parse(change,req.body).version)));
    router.post('/:platform/disconnect',async(req,res)=>success(req,res,await service.disconnect(req.auth,parse(platform,req.params.platform),parse(change,req.body).version)));
    router.use((error,req,res,next)=>error instanceof AuthError&&!res.headersSent?failure(req,res,error.status,error.code,error.message):next(error));
    return router;
}
