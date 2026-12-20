/** Test-only SQL contract simulator, using disposable IndexedDB fixtures.
 * Real production mutations are tested in the backend and live SQL scripts.
 */
import {createPostStore} from '../src/stores/usePostStore';
import {createLocalMediaStore} from '../src/stores/useMediaLibraryStore';
import {readMedia,saveMedia} from '../src/utils/mediaDatabase';
import {readPosts} from '../src/utils/postDatabase';
import {getFileKey} from '../src/utils/mediaUtils';
const postStore=createPostStore(async p=>p.map(x=>({id:'test-'+x.id,fingerprint:'test'})));
const mediaStore=createLocalMediaStore();
const version=x=>Date.parse(x.updatedAt||x.uploadedAt)||1;
const descriptor=(file,record)=>({id:getFileKey(file),name:file.name,type:file.type,size:file.size,lastModified:file.lastModified,
    displayName:record?.displayName||file.name,uploadedAt:record?.uploadedAt||new Date().toISOString(),canEdit:true,version:version(record||{})});
const postView=p=>({...p,canEdit:true,version:version(p),values:{...p.values,media:p.values.media.map(f=>descriptor(f))}});
function approvalTargets(posts,items){
    const accounts=JSON.parse(localStorage.getItem('aosmm-test-social-fixture')||'[]');
    return items.flatMap(item=>{
        const p=posts.find(row=>row.id===item.id);
        if(!p||version(p)!==item.version||p.status!=='pendingApproval')throw Error('Stale approval');
        return p.values.platforms.map(platformId=>{
            const media=p.values.media||[],caption=p.values.platformCaptions?.[platformId]||p.values.caption||'';
            const base={postId:p.id,targetId:p.id+platformId,platformId,caption};
            const supported=p.values.contentType==='post'&&(platformId==='facebook'&&((!media.length&&caption.trim())||(media.length===1&&['image/jpeg','image/png'].includes(media[0].type)&&media[0].size<=4*1024*1024))||platformId==='threads'&&!media.length&&caption.trim());
            if(!supported)return {...base,availability:'MANUAL'};
            const account=accounts.find(a=>a.platformId===platformId&&a.status==='VERIFIED');
            return account?{...base,availability:'AUTOMATIC',accountId:account.externalAccountId,connectionVersion:account.version,displayName:account.displayName}:{...base,availability:'NOT_CONNECTED'};
        });
    });
}
export async function workspaceMock(url,options,user,respond){
    try{
        const path=url.pathname.split('/workspace/')[1],method=options.method||'GET';
        const media=await readMedia(),posts=await readPosts();
        const findFile=id=>media.find(r=>r.id===id)?.file||posts.flatMap(p=>p.values.media||[]).find(f=>getFileKey(f)===id);
        const input=typeof options.body==='string'?JSON.parse(options.body):null;
        const values=v=>{const {mediaIds,...rest}=v;return {...rest,media:mediaIds.map(findFile)};};
        if(path==='media'&&method==='GET')return respond(200,{items:media.map(r=>descriptor(r.file,r)),nextCursor:null});
        if(path==='posts'&&method==='GET')return respond(200,{items:posts.map(postView),nextCursor:null});
        if(path==='media'&&method==='POST'){
            const name=decodeURIComponent(options.headers['X-AOSMM-Filename']),file=new File([options.body],name,{type:options.headers['X-AOSMM-Mime'],lastModified:Number(options.headers['X-AOSMM-Last-Modified'])});
            const record={id:getFileKey(file),file,name,type:file.type,size:file.size,lastModified:file.lastModified,uploadedAt:new Date().toISOString()};
            await saveMedia([record]);return respond(201,{record:descriptor(file,record)});
        }
        if(path.startsWith('media/')&&path.endsWith('/file')){
            const file=findFile(decodeURIComponent(path.slice(6,-5)));
            return file?new Response(file,{headers:{'Content-Type':file.type}}):respond(404,null,{message:'Missing media'});
        }
        if(path==='media/actions'){
            const ids=input.items.map(x=>x.id),unprotected=ids.filter(id=>input.name!==undefined||!posts.some(p=>p.values.media.some(f=>getFileKey(f)===id)));
            await mediaStore.getState().editRecords(unprotected,input.name);return respond(200,{changed:unprotected.length,protected:ids.length-unprotected.length});
        }
        if(path==='posts'&&method==='POST')return respond(201,postView(await postStore.getState().save(values(input.values),input.status)));
        if(path.startsWith('posts/')&&method==='PATCH'){
            const existing=posts.find(p=>p.id===path.slice(6));return respond(200,postView(await postStore.getState().save(values(input.values),input.status,existing)));
        }
        if(path==='posts/approval-preview'){
            if(!user.roles.includes('ADMINISTRATOR'))return respond(403,null,{message:'Administrator only'});
            return respond(200,{targets:approvalTargets(posts,input.items)});
        }
        if(path==='posts/actions'){
            if(['approve','reject'].includes(input.action)&&!user.roles.includes('ADMINISTRATOR'))return respond(403,null,{message:'Administrator only'});
            const expected=input.items.map(x=>posts.find(p=>p.id===x.id));if(expected.some((p,i)=>!p||version(p)!==input.items[i].version))throw Error('Stale post');
            const destinations=input.action==='approve'&&Array.isArray(input.destinations)?approvalTargets(posts,input.items).filter(t=>t.availability==='AUTOMATIC'):[];
            if(Array.isArray(input.destinations)&&(destinations.length!==input.destinations.length||destinations.some(t=>!input.destinations.some(d=>d.targetId===t.targetId&&d.accountId===t.accountId&&d.connectionVersion===t.connectionVersion))))throw Error('Stale destinations');
            if(input.action==='reschedule')await postStore.getState().reschedule(expected[0],input.slot.scheduleDate,input.slot.scheduleTime);
            else await postStore.getState().mutate(expected,input.action,input.action==='reject'?{rejectionReason:input.reason}:input.action==='bulkSchedule'?{slots:input.slots}:input.values);
            for(const t of destinations)localStorage.setItem('aosmm-test-execution-'+t.targetId,JSON.stringify({state:'ARMED',version:1,reason:'APPROVAL_AUTHORIZED',accountId:t.accountId,updatedAt:new Date().toISOString()}));
            const updated=await readPosts();return respond(200,expected.map(p=>{const next=updated.find(x=>x.id===p.id);return next?postView(next):{id:p.id,archived:true};}));
        }
        if(path.startsWith('posts/')&&path.endsWith('/repeat')){
            const p=posts.find(p=>p.id===path.slice(6,-7));return respond(201,(await postStore.getState().repeat(p,input.scheduleDate,input.scheduleTime,input.count,input.interval)).map(postView));
        }
        return respond(404,null,{message:'Not found'});
    }catch(error){return respond(400,null,{message:error.message});}
}
