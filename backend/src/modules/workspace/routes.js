/* eslint-disable no-control-regex -- reject control characters at the upload boundary. */
/** Protected workspace endpoints. Binary uploads bypass JSON parsing only for octet streams. */
import {Router} from 'express';
import {z} from 'zod';
import {success,failure} from '../../http/responses.js';
import {AuthError} from '../auth/service.js';
import {fields,editFields,item,uuid,parse,imported,invalid} from './validation.js';
import {uploadMetadata} from './storage.js';
const status=z.enum(['draft','pendingApproval']);
const page=z.object({limit:z.coerce.number().int().min(1).max(100).default(50),cursor:uuid.optional()}).strict();
const unique=items=>new Set(items.map(i=>i.id)).size===items.length;
const items=z.array(item).min(1).max(50).refine(unique);
const slot=z.object({scheduleDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),scheduleTime:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)}).strict();
const actionSchema=z.discriminatedUnion('action',[
    z.object({action:z.literal('approve'),items,destinations:z.array(z.object({
        targetId:uuid,accountId:z.string().regex(/^\d{1,32}$/),connectionVersion:z.number().int().positive().max(2147483646)
    }).strict()).max(250).refine(rows=>new Set(rows.map(r=>r.targetId)).size===rows.length).optional()}).strict(),
    ...['submit','delete'].map(action=>z.object({action:z.literal(action),items}).strict()),
    z.object({action:z.literal('reject'),items,reason:z.string().trim().min(1).max(1000)}).strict(),
    z.object({action:z.literal('edit'),items,values:editFields}).strict(),
    z.object({action:z.literal('reschedule'),items,slot}).strict(),
    z.object({action:z.literal('bulkSchedule'),items,slots:z.record(uuid,slot)}).strict()
]);
const decode=value=>{try{return decodeURIComponent(value||'');}catch{throw invalid('Invalid filename encoding.');}};
export function workspaceRoutes(workspace,auth,config){
    const router=Router({caseSensitive:true,strict:true});
    let uploads=0;
    router.use(async(req,res,next)=>{
        if(!['GET','HEAD','OPTIONS'].includes(req.method)&&(!config.origins.includes(req.get('Origin'))||req.get('X-AOSMM-Request')!=='1'))return failure(req,res,403,'CSRF_BLOCKED','Request origin or security header is invalid.');
        const match=/^Bearer ([A-Za-z0-9._-]{20,4096})$/.exec(req.get('Authorization')||'');
        req.auth=await auth.authenticate(match?.[1]);
        if(req.auth.user.mustChangePassword)return failure(req,res,403,'PASSWORD_CHANGE_REQUIRED','Change your temporary password first.');
        next();
    });
    router.get('/media',async(req,res)=>{const q=parse(page,req.query);return success(req,res,await workspace.mediaList(req.auth,q.limit,q.cursor));});
    router.post('/media',async(req,res)=>{
        if(req.get('Content-Type')!=='application/octet-stream'||req.get('Content-Encoding')||req.get('Transfer-Encoding'))throw new AuthError(415,'UNSUPPORTED_ENCODING','Use a single uncompressed binary file with a known length.');
        if(uploads>=2)throw new AuthError(429,'UPLOAD_BUSY','Two uploads are already active. Try again shortly.');
        const metadata=uploadMetadata({name:decode(req.get('X-AOSMM-Filename')),mime:req.get('X-AOSMM-Mime')||'',
            length:Number(req.get('Content-Length')),lastModified:Number(req.get('X-AOSMM-Last-Modified')),
            displayName:req.get('X-AOSMM-Display-Name')?decode(req.get('X-AOSMM-Display-Name')):undefined});
        uploads++;
        try{return success(req,res,await workspace.upload(req.auth,req,metadata),201);}finally{uploads--;}
    });
    router.get('/media/:id/file',async(req,res,next)=>{
        const f=await workspace.download(req.auth,parse(uuid,req.params.id));
        // No static file directory or public/tokenized URL. Express handles streaming and byte ranges.
        res.setHeader('Content-Type',f.type);
        res.setHeader('Content-Disposition',"inline; filename*=UTF-8''"+encodeURIComponent(f.name).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16)));
        res.setHeader('Cross-Origin-Resource-Policy','same-site');
        res.sendFile(f.path,{cacheControl:false,acceptRanges:true,lastModified:false,dotfiles:'deny'},error=>{if(error)next(error);});
    });
    router.post('/media/actions',async(req,res)=>{
        const input=parse(z.object({items,name:z.string().trim().min(1).max(200).regex(/^[^\x00-\x1f\x7f]+$/).optional()}).strict(),req.body);
        return success(req,res,await workspace.mediaEdit(req.auth,input.items,input.name));
    });
    router.get('/posts',async(req,res)=>{const q=parse(page,req.query);return success(req,res,await workspace.postsList(req.auth,q.limit,q.cursor));});
    router.post('/posts',async(req,res)=>{
        const input=parse(z.object({id:uuid,status,values:fields,legacy:imported.optional()}).strict(),req.body);
        return success(req,res,await workspace.create(req.auth,input),201);
    });
    router.patch('/posts/:id',async(req,res)=>{
        const input=parse(z.object({version:z.number().int().positive(),values:fields,status}).strict(),req.body);
        return success(req,res,await workspace.updateDraft(req.auth,{id:parse(uuid,req.params.id),version:input.version},input.values,input.status));
    });
    router.post('/posts/approval-preview',async(req,res)=>success(req,res,await workspace.previewApproval(req.auth,parse(z.object({items}).strict(),req.body).items)));
    router.post('/posts/actions',async(req,res)=>success(req,res,await workspace.actions(req.auth,parse(actionSchema,req.body))));
    router.post('/posts/:id/repeat',async(req,res)=>{
        const input=parse(slot.extend({version:z.number().int().positive(),count:z.number().int().min(1).max(50),interval:z.number().int().min(1).max(10080)}).strict(),req.body);
        return success(req,res,await workspace.repeat(req.auth,{id:parse(uuid,req.params.id),version:input.version},input.scheduleDate,input.scheduleTime,input.count,input.interval),201);
    });
    router.use((error,req,res,next)=>error instanceof AuthError&&!res.headersSent?failure(req,res,error.status,error.code,error.message):next(error));
    return router;
}
