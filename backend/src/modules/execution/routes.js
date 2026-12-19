/** Administrator-only dispatch workflow. No token or provider URL in inputs. */
import {Router} from 'express';
import {z} from 'zod';
import {success,failure} from '../../http/responses.js';
import {AuthError,admin,forbidden} from '../auth/service.js';
import {parse,uuid} from '../workspace/validation.js';
const version=z.number().int().min(0).max(2147483646);
const base=z.object({version}).strict();
const arm=z.object({version,connectionVersion:version.min(1),expectedAccountId:z.string().regex(/^\d{1,32}$/),confirmation:z.literal('AUTHORIZE_PUBLICATION')}).strict();
const manualReceipt=z.object({version,reference:z.string().trim().min(1).max(180).regex(/^[A-Za-z0-9_.:-]+$/),confirmation:z.literal('I_PUBLISHED_MANUALLY')}).strict();
export function executionRoutes(execution,auth,config){
    const router=Router({caseSensitive:true,strict:true});
    router.use(async(req,res,next)=>{
        if(!['GET','HEAD','OPTIONS'].includes(req.method)&&(!config.origins.includes(req.get('Origin'))||req.get('X-AOSMM-Request')!=='1'))return failure(req,res,403,'CSRF_BLOCKED','Request origin or security header is invalid.');
        const match=/^Bearer ([A-Za-z0-9._-]{20,4096})$/.exec(req.get('Authorization')||'');
        req.auth=await auth.authenticate(match?.[1]);
        if(req.auth.user.mustChangePassword)return failure(req,res,403,'PASSWORD_CHANGE_REQUIRED','Change your temporary password first.');
        if(!admin(req.auth.user))throw forbidden();next();
    });
    router.get('/:targetId',async(req,res)=>success(req,res,await execution.get(req.auth,parse(uuid,req.params.targetId))));
    router.post('/:targetId/authorize',async(req,res)=>success(req,res,await execution.arm(req.auth,parse(uuid,req.params.targetId),parse(arm,req.body))));
    router.post('/:targetId/cancel',async(req,res)=>success(req,res,await execution.cancel(req.auth,parse(uuid,req.params.targetId),parse(base,req.body).version)));
    router.post('/:targetId/manual',async(req,res)=>success(req,res,await execution.manual(req.auth,parse(uuid,req.params.targetId),parse(base,req.body).version)));
    router.post('/:targetId/manual-receipt',async(req,res)=>success(req,res,await execution.recordManual(req.auth,parse(uuid,req.params.targetId),parse(manualReceipt,req.body))));
    router.use((error,req,res,next)=>error instanceof AuthError&&!res.headersSent?failure(req,res,error.status,error.code,error.message):next(error));
    return router;
}
