/** SQL store adapters retain existing UI shapes. IndexedDB is read only during explicit migration. */
import {create} from 'zustand';
import {api,sessionGeneration,requireSessionGeneration} from '../auth/session';
import {listPosts,listMedia,uploadFile,withPost,fieldsFor,editFields,token,createSharedPost,resetUploadCache} from '../api/workspace';
import {announce} from '../utils/localSync';
import {createContentSchema} from '../schemas/createContentSchema';
function serializer(){
    let queue=Promise.resolve();
    return fn=>{const started=sessionGeneration();const result=queue.then(()=>{requireSessionGeneration(started);return fn();});queue=result.catch(()=>{});return result;};
}
export function createSqlPostStore(){
    const serialize=serializer();
    let generation=0;
    return create((set,get)=>{
        async function refresh(){
            const started=generation;
            try{const posts=await listPosts();if(started===generation)set({posts,status:'ready',error:''});return posts;}
            catch(error){if(started===generation)set({status:'error',error:error.message});throw error;}
        }
        async function committed(){
            announce('posts');await refresh().catch(()=>{});
        }
        function apply(rows){
            const map=new Map(rows.map(r=>[r.id,r]));
            set(state=>({posts:[...state.posts.filter(p=>!map.has(p.id)),...rows.filter(r=>!r.archived)]}));
        }
        return {
            posts:[],status:'loading',error:'',
            reset:()=>{generation++;set({posts:[],status:'loading',error:''});},
            load:()=>serialize(refresh),
            save:(values,status,expected=null)=>serialize(async()=>{
                if(!['draft','pendingApproval'].includes(status))throw Error('New content must pass administrator approval.');
                const v=status==='pendingApproval'?createContentSchema.parse(values):values;
                const started=sessionGeneration();
                const prepared=expected?await fieldsFor(v):null;requireSessionGeneration(started);
                const post=expected?withPost(await api('/workspace/posts/'+expected.id,{method:'PATCH',body:{version:expected.version,status,values:prepared}})):await createSharedPost(v,status);
                requireSessionGeneration(started);
                apply([post]);await committed();return post;
            }),
            mutate:(expected,action,values)=>serialize(async()=>{
                if(!expected.length)throw Error('Select at least one post.');
                const body={items:expected.map(token),action};
                if(action==='approve'&&Array.isArray(values?.destinations))body.destinations=values.destinations;
                if(action==='edit')body.values=editFields(values);
                if(action==='reject')body.reason=String(values?.rejectionReason||'').trim();
                if(action==='bulkSchedule')body.slots=Object.fromEntries(expected.map(p=>[p.id,{scheduleDate:values?.slots?.[p.id]?.scheduleDate,scheduleTime:values?.slots?.[p.id]?.scheduleTime}]));
                const rows=(await api('/workspace/posts/actions',{method:'POST',body})).map(withPost);
                apply(rows);await committed();return rows;
            }),
            reschedule:(expected,date,time)=>serialize(async()=>{
                const rows=(await api('/workspace/posts/actions',{method:'POST',body:{items:[token(expected)],action:'reschedule',slot:{scheduleDate:date,scheduleTime:time}}})).map(withPost);
                apply(rows);await committed();return get().posts.find(p=>p.id===expected.id)||rows[0];
            }),
            repeat:(expected,date,time,count,interval)=>serialize(async()=>{
                const rows=(await api('/workspace/posts/'+expected.id+'/repeat',{method:'POST',body:{version:expected.version,scheduleDate:date,scheduleTime:time,count,interval}})).map(withPost);
                apply(rows);await committed();return rows;
            })
        };
    });
}
export function createSqlMediaStore(){
    const serialize=serializer();let generation=0;
    return create((set,get)=>{
        async function refresh(){
            const started=generation;
            try{const records=await listMedia();if(started===generation)set({records,files:records.map(r=>r.file),status:'ready',error:''});return records;}
            catch(error){if(started===generation)set({status:'error',error:error.message});throw error;}
        }
        return {records:[],files:[],status:'loading',error:'',
            reset:()=>{generation++;set({records:[],files:[],status:'loading',error:''});},
            hydrate:()=>serialize(refresh),
            addFiles:incoming=>serialize(async()=>{
                set({status:'loading',error:''});
                const started=sessionGeneration();
                try{for(const file of incoming){requireSessionGeneration(started);await uploadFile(file);}requireSessionGeneration(started);await refresh();announce('media');}
                catch(error){set({status:'error',error:error.message});throw error;}
            }),
            editRecords:(ids,name)=>serialize(async()=>{
                const records=ids.map(id=>get().records.find(r=>r.id===id));
                if(records.some(r=>!r))throw Error('Media changed. Refresh and try again.');
                const result=await api('/workspace/media/actions',{method:'POST',body:{items:records.map(token),...(name===undefined?{}:{name})}});
                resetUploadCache();await refresh().catch(()=>{});announce('media');return result;
            })
        };
    });
}
