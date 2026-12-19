/** Local crypto vault: domain-separated key derived from the existing 256-bit
 * installation secret. Rotating that installation secret requires re-linking. */
import {createCipheriv,createDecipheriv,hkdfSync,randomBytes} from 'node:crypto';
const aad=(platform,id)=>Buffer.from(JSON.stringify(['aosmm-social-v1',platform,id]),'utf8');
export const validToken=token=>typeof token==='string'&&/^[A-Za-z0-9._~+/=-]{16,4096}$/.test(token);
export function createVault(secret){
    if(!/^[0-9a-f]{64}$/.test(secret||''))throw new Error('Invalid authentication key configuration.');
    const key=Buffer.from(hkdfSync('sha256',Buffer.from(secret,'hex'),Buffer.from('AOSMM local installation'),'social-token-encryption-v1',32));
    return {
        seal(platform,id,token){
            if(!validToken(token))throw new Error('Invalid credential format.');
            const nonce=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,nonce);
            cipher.setAAD(aad(platform,id));
            return ['v1',nonce.toString('base64url'),Buffer.concat([cipher.update(token,'utf8'),cipher.final()]).toString('base64url'),cipher.getAuthTag().toString('base64url')].join('.');
        },
        open(platform,id,envelope){
            const parts=typeof envelope==='string'?envelope.split('.'):[];
            if(parts.length!==4||parts[0]!=='v1'||parts[1].length!==16||parts[3].length!==22||parts[2].length>5500)throw new Error('Invalid credential envelope.');
            const decipher=createDecipheriv('aes-256-gcm',key,Buffer.from(parts[1],'base64url'));
            decipher.setAAD(aad(platform,id));decipher.setAuthTag(Buffer.from(parts[3],'base64url'));
            const token=Buffer.concat([decipher.update(Buffer.from(parts[2],'base64url')),decipher.final()]).toString('utf8');
            if(!validToken(token))throw new Error('Invalid credential format.');
            return token;
        }
    };
}
