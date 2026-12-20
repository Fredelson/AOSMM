/** Conservative common Meta profile. Only validated, unchanged MP4 bytes leave this PC. */
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
const run=promisify(execFile);
export const MAX_VIDEO=20*1024*1024;
const number=x=>typeof x==='number'||typeof x==='string'&&x.trim()!==''?Number(x):NaN;
function fps(text){
    if(typeof text!=='string'||!/^\d+\/\d+$/.test(text))return NaN;
    const [n,d]=text.split('/').map(Number);return d?n/d:NaN;
}
export function compatibleVideo(info){
    const streams=info?.streams;
    if(!Array.isArray(streams)||streams.length<1||streams.length>2)return false;
    const videos=streams.filter(s=>s.codec_type==='video'),audio=streams.filter(s=>s.codec_type==='audio');
    if(videos.length!==1||audio.length>1||streams.length!==videos.length+audio.length)return false;
    const v=videos[0],width=number(v.width),height=number(v.height),rate=fps(v.avg_frame_rate),duration=number(info.format?.duration);
    if(!Number.isInteger(width)||!Number.isInteger(height)||width<540||width>1080||height*9!==width*16||
        v.codec_name!=='h264'||v.pix_fmt!=='yuv420p'||v.disposition?.attached_pic===1||
        !Number.isFinite(rate)||rate<23.976||rate>60||!Number.isFinite(duration)||duration<4||duration>60)return false;
    if(v.tags?.rotate!==undefined&&number(v.tags.rotate)!==0)return false;
    if(v.side_data_list?.some(s=>s.rotation!==undefined&&number(s.rotation)!==0))return false;
    return !audio.length||(audio[0].codec_name==='aac'&&[44100,48000].includes(number(audio[0].sample_rate))&&[1,2].includes(number(audio[0].channels)));
}
export async function probeVideo(path){
    // Fixed arguments, no shell, no network protocols or external media references.
    const {stdout}=await run('ffprobe',['-v','error','-protocol_whitelist','file','-f','mov','-enable_drefs','0','-use_absolute_path','0',
        '-show_entries','format=duration:stream=codec_type,codec_name,width,height,pix_fmt,avg_frame_rate,sample_rate,channels:stream_disposition=attached_pic:stream_tags=rotate:stream_side_data=rotation',
        '-of','json','-i',path],{timeout:8000,maxBuffer:65536,windowsHide:true});
    return compatibleVideo(JSON.parse(stdout));
}
export async function verifiedVideo(storage,asset,probe=probeVideo){
    const opened=await storage.open(asset);
    if(asset.contentType!=='video/mp4'||opened.size<1||opened.size>MAX_VIDEO||opened.size!==Number(asset.sizeBytes))throw Error('Media size mismatch');
    if(!await probe(opened.path))throw Error('Unsupported video profile');
    const bytes=await readFile(opened.path);
    if(bytes.length!==opened.size||createHash('sha256').update(bytes).digest('hex')!==asset.sha256)throw Error('Media integrity mismatch');
    return new Blob([bytes],{type:'video/mp4'});
}
