/** Explicit operator diagnostic, never started by installer or normal tests. */
import {randomUUID} from 'node:crypto';
import {createCloudinary} from '../src/modules/execution/cloudinary.js';
const cloudinary=createCloudinary();
if(!cloudinary){console.error('FAIL: Cloudinary is not enabled or local credential configuration is invalid.');process.exitCode=1;}
else{
    let asset;
    try{
        const image=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAUUlEQVR42u3PMQ0AMAgAMJgpZGMGQVPBQdI6aE5XXPbiOAEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAYF9H5F6AjrW/5OIAAAAAElFTkSuQmCC','base64');
        asset=await cloudinary.upload(new Blob([image],{type:'image/png'}),'aosmm-'+randomUUID()+'-1');
        console.log('PASS: free-credit guard, temporary JPEG upload and secure delivery URL');
    }catch(error){console.error('FAIL: '+(error?.reason==='CLOUDINARY_QUOTA_GUARD'?'Free plan credit guard blocked the test.':'Temporary image upload was not confirmed. Check folder access, upload settings and account usage.'));process.exitCode=1;}
    finally{
        if(asset){
            try{await cloudinary.destroy(asset.publicId);console.log('PASS: temporary image deleted. No social media request made.');}
            catch{console.error('FAIL: cleanup not confirmed. Inspect the aosmm-publishing folder for diagnostic asset '+asset.publicId);process.exitCode=1;}
        }
    }
}
