import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createPublisher,directMode,UnpublishedContainerError,VideoOutcomeUnknown,MAX_PHOTO} from '../src/modules/execution/provider.js';
import {compatibleVideo,verifiedVideo,MAX_VIDEO} from '../src/modules/execution/video.js';
import {createCloudinary,hostedUrl,CloudinaryGuardError} from '../src/modules/execution/cloudinary.js';

const token='FIXTURE_TOKEN_NOT_REAL_123456',accountId='42',base='https://graph.facebook.com/v27.0/';
const photo=new Blob(['image'],{type:'image/png'}),video=new Blob(['video'],{type:'video/mp4'});
const img={contentType:photo.type,sizeBytes:photo.size},mp4={contentType:video.type,sizeBytes:video.size};
const uid='aosmm-'+randomUUID()+'-2',cloud='fixture';
const hostedImage={cloud,url:'https://res.cloudinary.com/'+cloud+'/image/upload/v1/'+uid+'.jpg'};
const hostedVideo={cloud,url:'https://res.cloudinary.com/'+cloud+'/video/upload/v1/'+uid+'.mp4',resourceType:'video'};
const story={contentType:'story'},reel={contentType:'reel'};
const publisher=(responses,calls)=>createPublisher(async(url,options)=>{
    calls.push({url,options});
    if(!responses.length)throw Error('Unexpected extra call');
    const result=responses.shift();
    if(result instanceof Error)throw result;
    return Response.json(result);
},async()=>{});
test('story/reel eligibility requires exact one-file types, bounded sizes, blank story caption, cloud hosting for Instagram only',()=>{
    assert.equal(directMode('facebook',story,[img],''),'FACEBOOK_PHOTO_STORY');
    assert.equal(directMode('facebook',story,[mp4],''),'FACEBOOK_VIDEO_STORY');
    assert.equal(directMode('facebook',reel,[mp4],'approved'),'FACEBOOK_REEL');
    assert.equal(directMode('instagram',story,[img],'',true),'INSTAGRAM_PHOTO_STORY');
    assert.equal(directMode('instagram',story,[mp4],'',true),'INSTAGRAM_VIDEO_STORY');
    assert.equal(directMode('instagram',reel,[mp4],'approved',true),'INSTAGRAM_REEL');
    for(const platform of ['facebook','instagram']){
        assert.equal(directMode(platform,story,[img],'caption',true),null);
        assert.equal(directMode(platform,story,[img,img],'',true),null);
        assert.equal(directMode(platform,reel,[img],'',true),null);
        assert.equal(directMode(platform,reel,[{...mp4,sizeBytes:MAX_VIDEO+1}],'',true),null);
        assert.equal(directMode(platform,story,[{...img,sizeBytes:MAX_PHOTO+1}],'',true),null);
        assert.equal(directMode(platform,reel,[{...mp4,contentType:'video/webm'}],'',true),null);
    }
    assert.equal(directMode('instagram',reel,[mp4],'caption',false),null);
    assert.equal(directMode('instagram',reel,[mp4],'a'.repeat(2201),true),null);
    assert.equal(directMode('threads',story,[img],'',true),null);
});
test('Facebook photo Story stages an unpublished image and publishes exactly once without a caption',async()=>{
    const calls=[],pub=publisher([{id:'100'},{success:true,post_id:'42_200'}],calls);
    assert.equal(await pub({mode:'FACEBOOK_PHOTO_STORY',token,accountId,caption:'',photo}),'42_200');
    assert.deepEqual(calls.map(x=>x.url),[base+'42/photos',base+'42/photo_stories']);
    assert.equal(calls[0].options.body.get('published'),'false');
    assert.equal(calls[1].options.body.get('photo_id'),'100');
    assert.equal(calls[1].options.body.has('caption'),false);
    const invalid=[],bad=publisher([{id:'100'},{success:true}],invalid);
    await assert.rejects(bad({mode:'FACEBOOK_PHOTO_STORY',token,accountId,caption:'',photo}));
    assert.equal(invalid.length,2);
    const blocked=[],guarded=publisher([{id:'100'}],blocked);
    await assert.rejects(guarded({mode:'FACEBOOK_PHOTO_STORY',token,accountId,caption:'',photo,beforeVisible:async()=>{throw new UnpublishedContainerError('Expired','PROMOTION_EXPIRED');}}),UnpublishedContainerError);
    assert.equal(blocked.length,1);
    await assert.rejects(pub({mode:'FACEBOOK_PHOTO_STORY',token,accountId,caption:'not blank',photo}),UnpublishedContainerError);
    assert.equal(calls.length,2);
});
test('Facebook video Story and Reel use a fixed token-safe upload host, finish once and require published status',async()=>{
    for(const [mode,edge] of [['FACEBOOK_VIDEO_STORY','video_stories'],['FACEBOOK_REEL','video_reels']]){
        const upload='https://rupload.facebook.com/video-upload/v27.0/101',calls=[];
        const pub=publisher([{video_id:'101',upload_url:upload},{success:true},{success:true},{id:'101',status:{video_status:'processing'}},{id:'101',status:{publishing_phase:{publish_status:'published'}}}],calls);
        const caption=mode.endsWith('REEL')?'Approved Reel #travel':'';
        assert.equal(await pub({mode,token,accountId,caption,photo:video}),'101');
        assert.deepEqual(calls.map(x=>x.url),[base+'42/'+edge,upload,base+'42/'+edge,base+'101?fields=status',base+'101?fields=status']);
        assert.equal(calls[0].options.body.get('upload_phase'),'start');
        assert.equal(calls[1].options.headers.Authorization,'OAuth '+token);
        assert.equal(calls[1].options.headers.file_size,String(video.size));
        assert.equal(calls[1].options.body,video);
        assert.equal(calls[2].options.body.get('upload_phase'),'finish');
        assert.equal(calls[2].options.body.get('video_id'),'101');
        assert.equal(calls[2].options.body.get('description'),mode.endsWith('REEL')?caption:null);
        assert.equal(calls[2].options.body.get('video_state'),mode.endsWith('REEL')?'PUBLISHED':null);
        for(const {url,options} of calls){assert.ok(!url.includes(token));assert.equal(options.redirect,'error');}
        const unsafe=[],bad=publisher([{video_id:'101',upload_url:'https://evil.example/video'}],unsafe);
        await assert.rejects(bad({mode,token,accountId,caption,photo:video}),UnpublishedContainerError);
        assert.equal(unsafe.length,1);
        const uncertain=[],timeout=publisher([{video_id:'101',upload_url:upload},{success:true},new Error('lost finish response')],uncertain);
        await assert.rejects(timeout({mode,token,accountId,caption,photo:video}),e=>e instanceof VideoOutcomeUnknown&&e.reference==='101');
        assert.equal(uncertain.length,3);
        const accepted=[],processing=publisher([{video_id:'101',upload_url:upload},{success:true},{success:true},...Array.from({length:8},()=>({id:'101',status:{video_status:'processing'}}))],accepted);
        await assert.rejects(processing({mode,token,accountId,caption,photo:video}),VideoOutcomeUnknown);
        assert.equal(accepted.filter(c=>c.options.body instanceof URLSearchParams&&c.options.body.get('upload_phase')==='finish').length,1);
    }
});
test('Instagram Stories and Reels use Unified Login media containers and publish only FINISHED',async()=>{
    for(const [mode,hosted,mediaType,field] of [
        ['INSTAGRAM_PHOTO_STORY',hostedImage,'STORIES','image_url'],
        ['INSTAGRAM_VIDEO_STORY',hostedVideo,'STORIES','video_url'],
        ['INSTAGRAM_REEL',hostedVideo,'REELS','video_url']
    ]){
        const calls=[],pub=publisher([{id:'201'},{status_code:'IN_PROGRESS'},{status_code:'FINISHED'},{id:'202'}],calls);
        const caption=mediaType==='REELS'?'Approved Reel':'';
        assert.equal(await pub({mode,token,accountId,caption,hosted}),'202');
        assert.deepEqual(calls.map(x=>x.url),[base+'42/media',base+'201?fields=status_code',base+'201?fields=status_code',base+'42/media_publish']);
        assert.equal(calls[0].options.body.get('media_type'),mediaType);
        assert.equal(calls[0].options.body.get(field),hosted.url);
        assert.equal(calls[0].options.body.get('caption'),mediaType==='REELS'?caption:null);
        assert.equal(calls[3].options.body.get('creation_id'),'201');
        const badCalls=[],bad=publisher([{id:'201'},{status_code:'ERROR'}],badCalls);
        await assert.rejects(bad({mode,token,accountId,caption,hosted}),UnpublishedContainerError);
        assert.equal(badCalls.length,2);
        const wrong=[],wrongMedia=publisher([],wrong);
        await assert.rejects(wrongMedia({mode,token,accountId,caption,hosted:field==='video_url'?hostedImage:hostedVideo}),UnpublishedContainerError);
        assert.equal(wrong.length,0);
    }
});
test('Cloudinary photo-story uses 9:16 pad, videos use untransformed video endpoint and matching cleanup resource',async()=>{
    const config={cloud,key:'12345678',secret:'fixture_secret_not_real'},calls=[];
    const engine=createCloudinary(config,async(url,options)=>{
        calls.push({url,options});
        if(url.endsWith('/usage'))return Response.json({plan:'Free',credits:{usage:1,limit:25}});
        if(url.endsWith('/destroy'))return Response.json({result:'ok'});
        const v=url.endsWith('/video/upload');return Response.json({public_id:uid,resource_type:v?'video':'image',format:v?'mp4':'jpg',bytes:100,secure_url:(v?hostedVideo:hostedImage).url});
    });
    const image=await engine.upload(photo,uid,'INSTAGRAM_PHOTO_STORY');
    assert.equal(image.url,hostedImage.url);assert.match(calls[1].options.body.get('transformation'),/w_1080,h_1920/);
    const clip=await engine.upload(video,uid,'INSTAGRAM_REEL');
    assert.equal(clip.resourceType,'video');assert.equal(clip.url,hostedVideo.url);
    assert.match(calls[3].url,/\/video\/upload$/);assert.equal(calls[3].options.body.has('transformation'),false);
    await engine.destroy(clip.publicId,clip.resourceType);assert.match(calls[4].url,/\/video\/destroy$/);
    assert.equal(hostedUrl(clip.url,cloud,'image'),false);assert.equal(hostedUrl(clip.url,cloud,'video'),true);
    const blocked=createCloudinary(config,async()=>Response.json({plan:'Free',credits:{usage:20,limit:25}}));
    await assert.rejects(blocked.upload(video,uid,'INSTAGRAM_REEL'),CloudinaryGuardError);
});
test('conservative video profile rejects wrong aspect, duration, codec, rotation and unapproved bytes',async()=>{
    const metadata={format:{duration:'5.0'},streams:[{codec_type:'video',codec_name:'h264',width:540,height:960,pix_fmt:'yuv420p',avg_frame_rate:'24/1'},{codec_type:'audio',codec_name:'aac',sample_rate:'48000',channels:2}]};
    assert.equal(compatibleVideo(metadata),true);
    for(const modify of [
        x=>x.format.duration='61',x=>x.streams[0].width=960,x=>x.streams[0].codec_name='vp9',x=>x.streams[0].side_data_list=[{rotation:90}],
        x=>x.streams[0].avg_frame_rate='12/1',x=>x.streams[1].codec_name='mp3'
    ]){const bad=structuredClone(metadata);modify(bad);assert.equal(compatibleVideo(bad),false);}
    const dir=await mkdtemp(join(tmpdir(),'aosmm-video-')),path=join(dir,'media'),bytes=Buffer.from('test');
    try{
        await writeFile(path,bytes);
        const asset={contentType:'video/mp4',sizeBytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')},storage={open:async()=>({path,size:bytes.length})};
        assert.equal((await verifiedVideo(storage,asset,async()=>true)).size,bytes.length);
        await assert.rejects(verifiedVideo(storage,asset,async()=>false));
        await writeFile(path,'edit');await assert.rejects(verifiedVideo(storage,asset,async()=>true));
    }finally{await rm(dir,{recursive:true,force:true});}
});
