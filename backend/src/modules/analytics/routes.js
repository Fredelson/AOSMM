/** Admin-only metrics and reporting endpoints. No credential fields accepted. */
import {Router} from 'express';
import {z} from 'zod';
import {success,failure} from '../../http/responses.js';
import {AuthError,admin,forbidden} from '../auth/service.js';
import {parse,uuid} from '../workspace/validation.js';
import {keys} from './provider.js';
import {platforms} from './report.js';
import {exportCsv,exportXlsx} from './export.js';
const count=z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const date=z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const source=z.enum(['API','MANUAL']);
const measuredAt=z.string().datetime({offset:false});
const query=z.object({source,from:date,to:date,platform:z.enum(['all',...platforms]).default('all'),targetId:uuid.optional()}).strict();
const metric=z.object(Object.fromEntries(keys.map(k=>[k,count.nullable().optional()]))).strict().refine(m=>keys.some(k=>m[k]!==null&&m[k]!==undefined),'At least one observed metric is required.');
const post=z.object({targetId:uuid,measuredAt,metrics:metric}).strict();
const account=z.object({platformId:z.enum(platforms),accountId:z.string().trim().min(1).max(100).regex(/^@?[A-Za-z0-9_.-]+$/),measuredAt,followers:count}).strict();
const page=z.object({limit:z.coerce.number().int().min(1).max(100).default(50),cursor:uuid.optional()}).strict();
export function analyticsRoutes(service,auth,config){
    const router=Router({caseSensitive:true,strict:true});
    router.use(async(req,res,next)=>{
        if(!['GET','HEAD','OPTIONS'].includes(req.method)&&(!config.origins.includes(req.get('Origin'))||req.get('X-AOSMM-Request')!=='1'))return failure(req,res,403,'CSRF_BLOCKED','Request origin or security header is invalid.');
        const match=/^Bearer ([A-Za-z0-9._-]{20,4096})$/.exec(req.get('Authorization')||'');
        req.auth=await auth.authenticate(match?.[1]);
        if(req.auth.user.mustChangePassword)return failure(req,res,403,'PASSWORD_CHANGE_REQUIRED','Change your temporary password first.');
        if(!admin(req.auth.user))throw forbidden();next();
    });
    router.get('/report',async(req,res)=>success(req,res,await service.report(req.auth,parse(query,req.query))));
    router.get('/targets',async(req,res)=>{const q=parse(page,req.query);return success(req,res,await service.targets(req.auth,q.limit,q.cursor));});
    router.post('/post',async(req,res)=>success(req,res,await service.addPost(req.auth,parse(post,req.body)),201));
    router.post('/account',async(req,res)=>success(req,res,await service.addAccount(req.auth,parse(account,req.body)),201));
    router.get('/control',async(req,res)=>success(req,res,await service.status(req.auth)));
    router.post('/control',async(req,res)=>success(req,res,await service.setEnabled(req.auth,parse(z.object({enabled:z.boolean(),version:z.number().int().positive().max(2147483646)}).strict(),req.body))));
    router.post('/sync',async(req,res)=>{parse(z.object({}).strict(),req.body);return success(req,res,await service.sync(req.auth));});
    router.get('/export',async(req,res)=>{
        const q=parse(query.extend({format:z.enum(['csv','xlsx']),table:z.enum(['posts','followers','summary','history']).default('posts')}).strict(),req.query);
        const {format,table,...filters}=q,report=await service.report(req.auth,filters);
        res.setHeader('Content-Disposition','attachment; filename="AOSMM-analytics.'+format+'"');
        res.setHeader('Content-Type',format==='xlsx'?'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':'text/csv; charset=utf-8');
        return res.send(format==='xlsx'?exportXlsx(report):exportCsv(report,table));
    });
    router.use((error,req,res,next)=>error instanceof AuthError&&!res.headersSent?failure(req,res,error.status,error.code,error.message):next(error));
    return router;
}
