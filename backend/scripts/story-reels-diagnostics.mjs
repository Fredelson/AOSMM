/** Offline media profile check; optional live Cloudinary check uploads only a synthetic clip. */
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {randomUUID} from 'node:crypto';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {probeVideo} from '../src/modules/execution/video.js';
import {createCloudinary} from '../src/modules/execution/cloudinary.js';
const run=promisify(execFile);
const options={windowsHide:true,timeout:30000,maxBuffer:65536};
const live=process.argv.includes('--live-cloudinary');
const dir=await mkdtemp(join(tmpdir(),'aosmm-video-test-'));
const path=join(dir,'test.mp4');
let stage='FFmpeg and FFprobe',possibleUpload=false;
const id='aosmm-'+randomUUID()+'-1';
try {
    await run('ffmpeg',['-nostdin','-hide_banner','-loglevel','error','-f','lavfi','-i','color=c=navy:s=540x960:r=24',
        '-f','lavfi','-i','anullsrc=r=48000:cl=stereo','-t','5','-c:v','libx264','-pix_fmt','yuv420p',
        '-c:a','aac','-movflags','+faststart',path],options);
    if(!await probeVideo(path))throw Error('Video profile rejected');
    console.log('PASS: local FFmpeg and FFprobe; compatible vertical MP4 generated and validated.');
    if(live){
        stage='Cloudinary configuration';
        const cloud=createCloudinary();
        if(!cloud)throw Error('Cloudinary not configured');
        stage='Cloudinary video upload (Free plan guard)';
        possibleUpload=true;
        const clip=new Blob([await readFile(path)],{type:'video/mp4'});
        const asset=await cloud.upload(clip,id,'INSTAGRAM_REEL');
        console.log('PASS: Cloudinary hosted MP4 created.');
        stage='Cloudinary video cleanup';
        await cloud.destroy(asset.publicId,asset.resourceType);
        possibleUpload=false;
        console.log('PASS: temporary Cloudinary video deleted.');
    }
    console.log('PASS: Story and Reel media diagnostics. No social post sent.');
}catch{
    console.error('FAIL: '+stage+'. Check configuration and media tools. No social post sent.');
    if(possibleUpload)console.error('If an upload succeeded but was not confirmed, check only this test asset in aosmm-publishing: '+id);
    process.exitCode=1;
}finally{
    await rm(dir,{recursive:true,force:true});
}
