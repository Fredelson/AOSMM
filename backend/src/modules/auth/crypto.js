/** Password KDF and strictly scoped JWTs. Node >=24.7 supplies native Argon2id. */
import { argon2, randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import jwt from 'jsonwebtoken';

const derive = promisify(argon2);
const parameters = {memory:65536, passes:3, parallelism:1, tagLength:32};
const hash = async (password, salt) => derive('argon2id',{...parameters,message:password,nonce:salt});
export const passwordValid = value => typeof value==='string' && value.length>=12 && Buffer.byteLength(value)<=256;
export async function hashPassword(password) {
    if (!passwordValid(password)) throw new Error('Password must contain at least 12 characters and at most 256 UTF-8 bytes.');
    const salt=randomBytes(16);
    return 'argon2id-v1:'+salt.toString('hex')+':'+(await hash(password,salt)).toString('hex');
}
// Unknown accounts do the same KDF work; malformed historical hashes fail closed.
const dummy='argon2id-v1:'+'00'.repeat(16)+':'+'00'.repeat(32);
export async function verifyPassword(password, encoded) {
    const match=/^argon2id-v1:([0-9a-f]{32}):([0-9a-f]{64})$/.exec(encoded||'');
    const [,salt,expected]=match||dummy.split(':');
    const actual=await hash(password,Buffer.from(salt,'hex'));
    return Boolean(match) && timingSafeEqual(actual,Buffer.from(expected,'hex'));
}
export const digest = value => createHash('sha256').update(value).digest('hex');
export const newRefresh = () => randomBytes(32).toString('base64url');
export const ACCESS_SECONDS=900;
export const SESSION_MS=7*24*60*60*1000;
export function tokenService(secret) {
    if (!/^[0-9a-f]{64}$/.test(secret||'')) throw new Error('Invalid authentication key configuration.');
    const key=Buffer.from(secret,'hex');
    return {
        issue:(userId,sessionId)=>jwt.sign({sid:sessionId},key,{algorithm:'HS256',issuer:'aosmm',audience:'aosmm-local',subject:userId,expiresIn:ACCESS_SECONDS}),
        verify(token){
            try {
                const claims=jwt.verify(token,key,{algorithms:['HS256'],issuer:'aosmm',audience:'aosmm-local',maxAge:ACCESS_SECONDS});
                if(typeof claims.sub!=='string'||typeof claims.sid!=='string'||typeof claims.exp!=='number') return null;
                return claims;
            } catch { return null; }
        }
    };
}
