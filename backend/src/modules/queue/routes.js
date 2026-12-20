/** Admin-only queue read/control. There is deliberately no publish endpoint. */
import {Router} from 'express';
import {z} from 'zod';
import {success,failure} from '../../http/responses.js';
import {AuthError,admin} from '../auth/service.js';
import {parse,uuid,forbidden} from '../workspace/validation.js';
const page=z.object({limit:z.coerce.number().int().min(1).max(100).default(50),cursor:uuid.optional(),scope:z.enum(['active','all']).default('all')}).strict();
export function queueRoutes(queue,auth,config,execution=null){
    const router=Router({caseSensitive:true,strict:true});
    router.use(async(req,res,next)=>{
        if(!['GET','HEAD','OPTIONS'].includes(req.method)&&(!config.origins.includes(req.get('Origin'))||req.get('X-AOSMM-Request')!=='1'))return failure(req,res,403,'CSRF_BLOCKED','Request origin or security header is invalid.');
        const match=/^Bearer ([A-Za-z0-9._-]{20,4096})$/.exec(req.get('Authorization')||'');
        req.auth=await auth.authenticate(match?.[1]);
        if(req.auth.user.mustChangePassword)return failure(req,res,403,'PASSWORD_CHANGE_REQUIRED','Change your temporary password first.');
        if(!admin(req.auth.user))throw forbidden();
        next();
    });
    router.get('/',async(req,res)=>{const q=parse(page,req.query);return success(req,res,await queue.list(req.auth,q.limit,q.cursor,q.scope));});
    router.post('/manual/:targetId',async(req,res)=>{parse(z.object({}).strict(),req.body);if(execution)return failure(req,res,409,'USE_EXECUTION','Use Publication details to reserve a tracked manual handoff.');return success(req,res,await queue.prepareManual(req.auth,parse(uuid,req.params.targetId)));});
    router.post('/control',async(req,res)=>{
        const input=parse(z.object({paused:z.boolean(),version:z.number().int().positive()}).strict(),req.body);
        return success(req,res,await queue.setPaused(req.auth,input.paused,input.version));
    });
    router.post('/reconcile',async(req,res)=>{
        parse(z.object({}).strict(),req.body);
        return success(req,res,await queue.reconcile(req.auth));
    });
    router.use((error,req,res,next)=>error instanceof AuthError&&!res.headersSent?failure(req,res,error.status,error.code,error.message):next(error));
    return router;
}
