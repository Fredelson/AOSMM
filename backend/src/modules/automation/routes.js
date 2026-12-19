/** Strict administrator-only control surface. The webhook is outgoing only. */
import {Router} from 'express';
import {z} from 'zod';
import {success,failure} from '../../http/responses.js';
import {AuthError,admin,forbidden} from '../auth/service.js';
import {parse,uuid} from '../workspace/validation.js';
const configSchema=z.object({version:z.number().int().min(1).max(2147483646),enabled:z.boolean(),approvalAlerts:z.boolean(),publishingAlerts:z.boolean(),analyticsAlerts:z.boolean(),key:z.string().regex(/^[a-f0-9]{64}$/).optional(),clearKey:z.boolean().optional()}).strict();
const listSchema=z.object({limit:z.coerce.number().int().min(1).max(100).default(50),cursor:uuid.optional(),state:z.enum(['all','PENDING','SENDING','DELIVERED','UNCERTAIN','FAILED','CANCELLED']).default('all')}).strict();
export function automationRoutes(service,auth,config){
    const router=Router({caseSensitive:true,strict:true});
    router.use(async(req,res,next)=>{
        if(!['GET','HEAD','OPTIONS'].includes(req.method)&&(!config.origins.includes(req.get('Origin'))||req.get('X-AOSMM-Request')!=='1'))return failure(req,res,403,'CSRF_BLOCKED','Request origin or security header is invalid.');
        const match=/^Bearer ([A-Za-z0-9._-]{20,4096})$/.exec(req.get('Authorization')||'');req.auth=await auth.authenticate(match?.[1]);
        if(req.auth.user.mustChangePassword)return failure(req,res,403,'PASSWORD_CHANGE_REQUIRED','Change your temporary password first.');
        if(!admin(req.auth.user))throw forbidden();next();
    });
    router.get('/control',async(req,res)=>success(req,res,await service.status(req.auth)));
    router.post('/control',async(req,res)=>success(req,res,await service.configure(req.auth,parse(configSchema,req.body))));
    router.get('/jobs',async(req,res)=>success(req,res,await service.list(req.auth,parse(listSchema,req.query))));
    router.post('/test',async(req,res)=>{parse(z.object({}).strict(),req.body);return success(req,res,await service.enqueueTest(req.auth),201);});
    router.post('/jobs/:eventId/retry',async(req,res)=>{
        const id=parse(uuid,req.params.eventId),input=parse(z.object({attempts:z.number().int().min(1).max(2),confirmation:z.literal('RETRY_NOTIFICATION')}).strict(),req.body);
        return success(req,res,await service.retry(req.auth,id,input.attempts));
    });
    router.use((error,req,res,next)=>error instanceof AuthError&&!res.headersSent?failure(req,res,error.status,error.code,error.message):next(error));
    return router;
}
