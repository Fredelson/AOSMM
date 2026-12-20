import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {cloudinaryConfig,createCloudinary,CloudinaryGuardError,hostedUrl} from '../src/modules/execution/cloudinary.js';
const config={cloud:'fixture',key:'12345678',secret:'fixture_secret_not_real'};
const id='aosmm-'+randomUUID()+'-2';
const url='https://res.cloudinary.com/fixture/image/upload/v1/'+id+'.jpg';
const photo=new Blob(['png'],{type:'image/png'});
test('Cloudinary requires explicit valid local credentials',()=>{
    assert.equal(cloudinaryConfig({}),null);
    assert.equal(cloudinaryConfig({AOSMM_CLOUDINARY_ENABLED:'true'}),null);
    assert.deepEqual(cloudinaryConfig({AOSMM_CLOUDINARY_ENABLED:'true',AOSMM_CLOUDINARY_CLOUD_NAME:config.cloud,AOSMM_CLOUDINARY_API_KEY:config.key,AOSMM_CLOUDINARY_API_SECRET:config.secret}),config);
});
test('Cloudinary checks Free credits, sends fixed authenticated upload and deletes only its own temporary ID',async()=>{
    const calls=[],service=createCloudinary(config,async(u,o)=>{
        calls.push({u,o});
        if(u.endsWith('/usage'))return Response.json({plan:'Free',credits:{usage:3,limit:25}});
        if(u.endsWith('/upload'))return Response.json({public_id:id,format:'jpg',bytes:100,secure_url:url});
        return Response.json({result:'ok'});
    });
    const asset=await service.upload(photo,id);
    assert.deepEqual(asset,{publicId:id,url,cloud:config.cloud});
    await service.destroy(id);
    assert.deepEqual(calls.map(x=>x.u),['https://api.cloudinary.com/v1_1/fixture/usage','https://api.cloudinary.com/v1_1/fixture/image/upload','https://api.cloudinary.com/v1_1/fixture/image/destroy']);
    for(const {o,u} of calls){assert.ok(!u.includes(config.secret));assert.equal(o.redirect,'error');assert.match(o.headers.Authorization,/^Basic /);}
    assert.equal(calls[1].o.body.get('asset_folder'),'aosmm-publishing');
    assert.equal(calls[1].o.body.get('overwrite'),'false');
    assert.equal(calls[1].o.body.get('format'),'jpg');
    assert.match(calls[1].o.body.get('transformation'),/c_pad/);
    await assert.rejects(service.destroy('other-asset'));
    assert.equal(calls.length,3);
});
test('Cloudinary blocks on high usage, unexpected plans, missing quota, invalid URL, or unexpected asset',async()=>{
    for(const usage of [{plan:'Free',credits:{usage:20,limit:25}},{plan:'Plus',credits:{usage:0,limit:25}},{plan:'Free'}]){
        let calls=0;
        const service=createCloudinary(config,async()=>{calls++;return Response.json(usage);});
        await assert.rejects(service.upload(photo,id),e=>e instanceof CloudinaryGuardError&&e.reason==='CLOUDINARY_QUOTA_GUARD');
        assert.equal(calls,1);
    }
    assert.equal(hostedUrl(url,'fixture'),true);
    for(const bad of [url+'?a=1',url.replace('fixture','wrong'),url.replace('res.cloudinary.com','evil.example')])assert.equal(hostedUrl(bad,'fixture'),false);
    const service=createCloudinary(config,async(u)=>Response.json(u.endsWith('/usage')?{plan:'Free',credits:{usage:0,limit:25}}:{public_id:'other-asset',format:'jpg',bytes:100,secure_url:url}));
    await assert.rejects(service.upload(photo,id));
});
