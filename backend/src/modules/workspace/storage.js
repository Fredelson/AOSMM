/* eslint-disable no-control-regex -- reject control characters at the upload boundary. */
/** Bounded, content-addressed local storage. The client never supplies a path.
 * Only known binary signatures are accepted. This is not malware scanning or decoding.
 */
import { createHash,randomUUID } from 'node:crypto';
import { createWriteStream,createReadStream } from 'node:fs';
import { mkdir,lstat,realpath,link,unlink,stat,statfs } from 'node:fs/promises';
import path,{ resolve,join,extname } from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { AuthError } from '../auth/service.js';
import { invalid } from './validation.js';
export const MAX_IMAGE=10*1024*1024,MAX_VIDEO=100*1024*1024;
const formats={'.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp','.mp4':'video/mp4','.mov':'video/quicktime','.webm':'video/webm'};
const hex=(b,n)=>b.subarray(0,n).toString('hex');
const ascii=(b,start,end)=>b.toString('ascii',start,end);
export function signature(b,type){
    if(type==='image/jpeg')return hex(b,3)==='ffd8ff';
    if(type==='image/png')return hex(b,8)==='89504e470d0a1a0a';
    if(type==='image/webp')return ascii(b,0,4)==='RIFF'&&ascii(b,8,12)==='WEBP';
    if(type==='video/webm')return hex(b,4)==='1a45dfa3'&&b.includes(Buffer.from('webm'));
    if(type==='video/mp4'||type==='video/quicktime'){
        if(b.length<16||ascii(b,4,8)!=='ftyp')return false;
        const brand=ascii(b,8,12);
        return type==='video/quicktime'?brand==='qt  ':['isom','iso2','iso4','iso5','iso6','mp41','mp42','avc1','M4V ','dash','MSNV'].includes(brand);
    }
    return false;
}
export function uploadMetadata({name,mime,length,lastModified,displayName}){
    // Reject control characters, separators, Windows stream names and deceptive names.
    if(typeof name!=='string'||name.length<1||name.length>255||/[\\/:*?"<>|\x00-\x1f\x7f]/.test(name)||name==='.'||name==='..'||/[. ]$/.test(name))throw invalid('Invalid original filename.');
    const type=formats[extname(name).toLowerCase()];
    if(!type||(mime&&mime!==type))throw invalid('Only matching JPEG, PNG, WebP, MP4, MOV and WebM files are supported.');
    const limit=type.startsWith('image/')?MAX_IMAGE:MAX_VIDEO;
    if(!Number.isSafeInteger(length)||length<=0)throw new AuthError(411,'LENGTH_REQUIRED','Provide a non-empty file with a known byte length.');
    if(length>limit)throw new AuthError(413,'BODY_TOO_LARGE','File exceeds its permitted size.');
    if(!Number.isSafeInteger(lastModified)||lastModified<0||lastModified>8640000000000000)throw invalid('Invalid source timestamp.');
    if(displayName!==undefined&&(typeof displayName!=='string'||displayName.trim().length<1||displayName.length>200||/[\x00-\x1f\x7f]/.test(displayName)))throw invalid('Invalid library name.');
    return {name,type,length,lastModified,displayName:displayName?.trim()};
}
export const storageRoot=fileURLToPath(new URL('../../../uploads/step19/',import.meta.url));
/** Validate the full directory chain, rather than comparing short and long
 * Windows filenames as strings. Each resolved child must remain under its
 * already-verified canonical parent. Reject directory links before creating
 * descendants, including NTFS junctions exposed as symbolic links by lstat.
 * The optional filesystem/path implementations support offline regression tests.
 */
export async function prepareStorageDirectory(root,fs={mkdir,lstat,realpath},paths=path,windows=process.platform==='win32'){
    root=paths.resolve(root);
    const volume=paths.parse(root).root;
    const same=(a,b)=>windows?paths.resolve(a).toLowerCase()===paths.resolve(b).toLowerCase():paths.resolve(a)===paths.resolve(b);
    let candidate=volume,canonical=await fs.realpath(volume);
    const volumeInfo=await fs.lstat(volume);
    if(!volumeInfo.isDirectory()||volumeInfo.isSymbolicLink()||!same(volume,canonical))throw new Error('Unsafe media directory');
    for(const part of paths.relative(volume,root).split(paths.sep).filter(Boolean)){
        candidate=paths.join(candidate,part);
        let info;
        try{info=await fs.lstat(candidate);}
        catch(error){
            if(error.code!=='ENOENT')throw error;
            // A concurrent request may have created the same folder already.
            await fs.mkdir(candidate).catch(e=>{if(e.code!=='EEXIST')throw e;});
            info=await fs.lstat(candidate);
        }
        if(!info.isDirectory()||info.isSymbolicLink())throw new Error('Unsafe media directory');
        const actual=await fs.realpath(candidate);
        // An NTFS 8.3 alias expands the basename but retains the same real parent.
        // On POSIX, a differing full path is not accepted.
        if(!same(paths.dirname(actual),canonical)||(!windows&&!same(actual,candidate)))throw new Error('Unsafe media directory');
        canonical=actual;
    }
    return canonical;
}
export function createStorage(root=storageRoot){
    root=resolve(root);
    async function ready(){await prepareStorageDirectory(root);}
    const target=key=>{
        if(!/^ws19-[0-9a-f]{64}$/.test(key))throw new Error('Invalid managed storage key');
        return join(root,key);
    };
    async function verifyExisting(path,sha,length){
        const info=await lstat(path);
        if(!info.isFile()||info.isSymbolicLink()||info.size!==length)throw new Error('Media file integrity mismatch');
        const hash=createHash('sha256');
        for await(const chunk of createReadStream(path))hash.update(chunk);
        if(hash.digest('hex')!==sha)throw new Error('Media file integrity mismatch');
    }
    return {
        async ingest(stream,metadata){
            await ready();
            const free=await statfs(root);
            if(Number(free.bavail)*Number(free.bsize)<metadata.length+256*1024*1024)throw new AuthError(507,'STORAGE_FULL','Insufficient local storage.');
            const temp=join(root,'.pending-'+randomUUID()),hash=createHash('sha256');
            let bytes=0,header=Buffer.alloc(0);
            const meter=new Transform({transform(chunk,_encoding,done){
                bytes+=chunk.length;
                if(bytes>metadata.length)return done(invalid('File length does not match.'));
                hash.update(chunk);
                if(header.length<4096)header=Buffer.concat([header,chunk.subarray(0,4096-header.length)]);
                done(null,chunk);
            }});
            try{
                await pipeline(stream,meter,createWriteStream(temp,{flags:'wx',mode:0o600}));
                if(bytes!==metadata.length||!signature(header,metadata.type))throw invalid('The file signature or length does not match its format.');
                const sha=hash.digest('hex'),key='ws19-'+sha,final=target(key);
                // Atomic no-overwrite placement on the same local filesystem. A failed DB commit
                // may leave a harmless unregistered blob; never delete a possibly shared blob.
                try{await link(temp,final);}
                catch(error){if(error.code!=='EEXIST')throw error;await verifyExisting(final,sha,bytes);}
                return {key,sha,bytes};
            }finally{await unlink(temp).catch(error=>{if(error.code!=='ENOENT')throw error;});}
        },
        async open(asset){
            await ready();
            const path=target(asset.storageKey);
            const info=await lstat(path).catch(error=>{if(error.code==="ENOENT")throw new AuthError(503,"MEDIA_UNAVAILABLE","Media file is missing or damaged.");throw error;});
            if(!info.isFile()||info.isSymbolicLink()||info.size!==Number(asset.sizeBytes))throw new AuthError(503,'MEDIA_UNAVAILABLE','Media file is missing or damaged.');
            return {path,size:(await stat(path)).size};
        }
    };
}
