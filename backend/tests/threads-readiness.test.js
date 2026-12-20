import test from 'node:test';
import assert from 'node:assert/strict';
import {createPublisher,UnpublishedContainerError} from '../src/modules/execution/provider.js';

const base='https://graph.threads.net/v1.0/';
const token='FIXTURE_TOKEN_NOT_REAL_123456';
const hosted={cloud:'fixture',url:'https://res.cloudinary.com/fixture/image/upload/v1/aosmm-53f008b2-ade5-47d3-b1ea-9ceb93e479dc-2.jpg'};
const details={mode:'THREADS_PHOTO',accountId:'42',token,caption:'Approved caption',hosted};
function fixture(responses){
    const calls=[],waits=[],guard=[];
    let elapsed=0;
    const publish=createPublisher(async(url,options)=>{
        calls.push({url,options,elapsed});
        assert.ok(!url.includes(token));
        assert.equal(options.headers.Authorization,'Bearer '+token);
        assert.equal(options.redirect,'error');
        assert.equal(options.signal.aborted,false);
        assert.ok(responses.length,'Unexpected extra provider request');
        const result=responses.shift();
        if(result instanceof Error)throw result;
        return Response.json(result,{status:result.error?400:200});
    },async(ms,unused,{signal})=>{
        assert.equal(signal.aborted,false);
        waits.push(ms);elapsed+=ms;
    });
    return {calls,waits,guard,run:overrides=>publish({...details,beforeVisible:async()=>guard.push(elapsed),...overrides})};
}
test('Threads image finishes after 15 seconds, then publishes once with the approved caption and guard',async()=>{
    const f=fixture([{id:'123'},{status:'IN_PROGRESS'},{status:'FINISHED'},{id:'456'}]);
    assert.equal(await f.run(),'456');
    assert.deepEqual(f.waits,[15000]);
    assert.deepEqual(f.guard,[15000]);
    assert.deepEqual(f.calls.map(c=>[c.url,c.options.method,c.elapsed]),[
        [base+'42/threads','POST',0],[base+'123?fields=status','GET',0],
        [base+'123?fields=status','GET',15000],[base+'42/threads_publish','POST',15000]
    ]);
    assert.equal(f.calls[0].options.body.get('text'),details.caption);
    assert.equal(f.calls[0].options.body.get('image_url'),hosted.url);
    assert.equal(f.calls[3].options.body.get('creation_id'),'123');
});
test('Threads image may finish on the final 60-second check; no extra create or publish',async()=>{
    const f=fixture([{id:'123'},...Array.from({length:4},()=>({status:'IN_PROGRESS'})),{status:'FINISHED'},{id:'456'}]);
    assert.equal(await f.run(),'456');
    assert.deepEqual(f.waits,[15000,15000,15000,15000]);
    assert.deepEqual(f.guard,[60000]);
    assert.equal(f.calls.filter(c=>c.options.method==='POST').length,2);
});
test('Threads preparation timeout is blocked before any visible write, with a specific reason',async()=>{
    const f=fixture([{id:'123'},...Array.from({length:5},()=>({status:'IN_PROGRESS'}))]);
    await assert.rejects(f.run(),e=>e instanceof UnpublishedContainerError&&e.guard==='THREADS_MEDIA_PROCESSING_TIMEOUT');
    assert.deepEqual(f.waits,[15000,15000,15000,15000]);
    assert.equal(f.calls.filter(c=>c.options.method==='POST').length,1);
    assert.equal(f.guard.length,0);
});
test('Threads explicit preparation failures have safe specific reasons and are never published',async()=>{
    for(const [responses,reason] of [
        [[{error:{code:10,message:'secret'}}],'THREADS_CONTAINER_CREATE_FAILED'],
        [[{id:'123'},{error:{code:100,message:'secret'}}],'THREADS_STATUS_CHECK_FAILED'],
        [[{id:'123'},{status:'ERROR',error_message:'secret'}],'THREADS_MEDIA_PROCESSING_ERROR'],
        [[{id:'123'},{status:'EXPIRED'}],'THREADS_CONTAINER_EXPIRED'],
        [[{id:'123'},{status:'unknown'}],'THREADS_STATUS_NOT_CONFIRMED'],
    ]){
        const f=fixture(responses);
        await assert.rejects(f.run(),e=>e instanceof UnpublishedContainerError&&e.guard===reason&&!e.message.includes('secret'));
        assert.equal(f.calls.some(c=>c.url.endsWith('/threads_publish')),false);
        assert.equal(f.guard.length,0);
    }
});
test('Threads does not replay an ambiguous publish or publish an unexpectedly PUBLISHED container',async()=>{
    const f=fixture([{id:'123'},{status:'FINISHED'},new Error('lost publish response')]);
    await assert.rejects(f.run(),e=>!(e instanceof UnpublishedContainerError));
    assert.equal(f.calls.filter(c=>c.url.endsWith('/threads_publish')).length,1);
    const unexpected=fixture([{id:'123'},{status:'PUBLISHED'}]);
    await assert.rejects(unexpected.run(),e=>!(e instanceof UnpublishedContainerError));
    assert.equal(unexpected.calls.length,2);
});
test('Threads approval expiry or cancellation during processing still prevents visible publication',async()=>{
    const f=fixture([{id:'123'},{status:'IN_PROGRESS'},{status:'FINISHED'}]);
    await assert.rejects(f.run({beforeVisible:async()=>{throw new UnpublishedContainerError('Guard changed','PROMOTION_EXPIRED');}}),e=>e instanceof UnpublishedContainerError&&e.guard==='PROMOTION_EXPIRED');
    assert.deepEqual(f.waits,[15000]);
    assert.equal(f.calls.some(c=>c.url.endsWith('/threads_publish')),false);
});
