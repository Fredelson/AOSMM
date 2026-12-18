/** Cookie refresh credentials are never exposed to JavaScript; access JWT lives in memory. */
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { success,failure } from '../../http/responses.js';
import { AuthError,publicUser } from './service.js';
import { passwordValid } from './crypto.js';
const cookie='aosmm_refresh';
const cookieOptions={httpOnly:true,sameSite:'strict',path:'/api/v1/auth',secure:false};
const id=z.uuid();
const email=z.string().trim().toLowerCase().email().max(254);
const password=z.string().refine(passwordValid);
const oldPassword=z.string().min(1).refine(s=>Buffer.byteLength(s)<=256);
const displayName=z.string().trim().min(1).max(120);
const readCookie=req=>{
    const entries=(req.headers.cookie||'').split(';').map(s=>s.trim()).filter(s=>s.startsWith(cookie+'='));
    const raw=entries.length===1?entries[0].slice(cookie.length+1):'';
    return /^[A-Za-z0-9_-]{43}$/.test(raw)?raw:null;
};
const parse=(schema,value)=>{
    const result=schema.safeParse(value);
    if(!result.success)throw new AuthError(400,'VALIDATION_ERROR','Check the submitted fields and password requirements.');
    return result.data;
};
export function authRoutes(auth,config){
    const router=Router({caseSensitive:true,strict:true});
    // Strict Origin + non-simple custom header for all unsafe methods, including login.
    router.use((req,res,next)=>{
        if(!['GET','HEAD','OPTIONS'].includes(req.method)&&(!config.origins.includes(req.get('Origin'))||req.get('X-AOSMM-Request')!=='1'))return failure(req,res,403,'CSRF_BLOCKED','Request origin or security header is invalid.');
        next();
    });
    const guard=async(req,res,next)=>{
        const match=/^Bearer ([A-Za-z0-9._-]{20,4096})$/.exec(req.get('Authorization')||'');
        req.auth=await auth.authenticate(match?.[1]);
        next();
    };
    const changed=(req,res,next)=>req.auth.user.mustChangePassword?failure(req,res,403,'PASSWORD_CHANGE_REQUIRED','Change your temporary password first.'):next();
    const send=(req,res,result)=>{
        res.cookie(cookie,result.refresh,{...cookieOptions,expires:result.expiresAt});
        return success(req,res,{user:result.user,accessToken:result.accessToken});
    };
    const loginLimit=rateLimit({windowMs:60_000,limit:10,standardHeaders:'draft-7',legacyHeaders:false,validate:{xForwardedForHeader:false},handler:(req,res)=>failure(req,res,429,'LOGIN_LIMITED','Too many sign-in attempts. Try again later.')});
    router.post('/auth/login',loginLimit,async(req,res)=>{
        const input=parse(z.object({email,password:oldPassword}).strict(),req.body);
        return send(req,res,await auth.login(input.email,input.password));
    });
    router.post('/auth/refresh',async(req,res)=>{
        const raw=readCookie(req);
        if(!raw)throw new AuthError(401,'AUTH_REQUIRED','Sign in to continue.');
        try{return send(req,res,await auth.refresh(raw));}
        catch(e){if(e instanceof AuthError)res.clearCookie(cookie,cookieOptions);throw e;}
    });
    router.post('/auth/logout',async(req,res)=>{
        await auth.logout(readCookie(req),/^Bearer ([A-Za-z0-9._-]{20,4096})$/.exec(req.get('Authorization')||'')?.[1]);res.clearCookie(cookie,cookieOptions);
        return success(req,res,{signedOut:true});
    });
    router.get('/auth/me',guard,(req,res)=>success(req,res,publicUser(req.auth.user)));
    router.get('/auth/sessions',guard,async(req,res)=>success(req,res,(await auth.sessions(req.auth)).map(s=>({...s,current:s.id===req.auth.sid}))));
    router.delete('/auth/sessions/:id',guard,async(req,res)=>{
        const sessionId=parse(id,req.params.id);await auth.revoke(req.auth,sessionId);
        if(sessionId===req.auth.sid)res.clearCookie(cookie,cookieOptions);
        return success(req,res,{revoked:true});
    });
    router.post('/auth/password',guard,async(req,res)=>{
        const input=parse(z.object({current:oldPassword,next:password}).strict(),req.body);
        await auth.changePassword(req.auth,input.current,input.next);res.clearCookie(cookie,cookieOptions);return success(req,res,{changed:true});
    });
    router.get('/admin/users',guard,changed,async(req,res)=>success(req,res,await auth.users(req.auth)));
    router.post('/admin/users',guard,changed,async(req,res)=>success(req,res,await auth.createStaff(req.auth,parse(z.object({email,displayName,password}).strict(),req.body)),201));
    router.patch('/admin/users/:id',guard,changed,async(req,res)=>success(req,res,await auth.updateStaff(req.auth,parse(id,req.params.id),parse(z.object({displayName:displayName.optional(),enabled:z.boolean().optional(),password:password.optional()}).strict().refine(x=>Object.keys(x).length>0),req.body))));
    router.get('/admin/activity',guard,changed,async(req,res)=>success(req,res,await auth.activity(req.auth)));
    router.post('/admin/local-decisions',guard,changed,async(req,res)=>{
        const item=z.object({id:z.string().min(1).max(100),fingerprint:z.string().regex(/^[0-9a-f]{64}$/),title:z.string().max(100)}).strict();
        const input=parse(z.object({items:z.array(item).min(1).max(50),decision:z.enum(['APPROVED','REJECTED']),notes:z.string().trim().max(1000).optional()}).strict().refine(x=>x.decision!=='REJECTED'||Boolean(x.notes)),req.body);
        return success(req,res,await auth.localDecision(req.auth,input.items,input.decision,input.notes));
    });
    router.get('/admin/revisions',guard,changed,async(req,res)=>success(req,res,await auth.pending(req.auth)));
    router.post('/admin/revisions/:id/decision',guard,changed,async(req,res)=>{
        const input=parse(z.object({decision:z.enum(['APPROVED','REJECTED']),notes:z.string().trim().max(1000).optional()}).strict().refine(x=>x.decision!=='REJECTED'||Boolean(x.notes)),req.body);
        return success(req,res,await auth.review(req.auth,parse(id,req.params.id),input.decision,input.notes));
    });
    router.use((err,req,res,next)=>err instanceof AuthError?failure(req,res,err.status,err.code,err.message):next(err));
    return router;
}
