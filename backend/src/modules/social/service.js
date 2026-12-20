/** Persist identity-check results and sealed credentials with optimistic locking.
 * Credentials are write-only at the HTTP boundary. Provider verification is
 * outside database transactions; permissions and version are rechecked at commit. */
import {AuthError,admin,audit,transaction} from '../auth/service.js';
import {createVault} from './vault.js';
import {createProvider,expectedMatches,supported,MANUAL_PLATFORMS} from './provider.js';
const conflict=()=>new AuthError(409,'SOCIAL_STALE','Account changed in another session. Refresh and try again.');
const missing=()=>new AuthError(404,'SOCIAL_NOT_FOUND','Connection is not configured.');
const iso=x=>x?new Date(x).toISOString():null;
const fields={platformId:true,externalAccountId:true,displayName:true,status:true,version:true,lastCheckedAt:true,updatedAt:true};
const view=row=>({platformId:row.platformId,status:row.status,externalAccountId:row.externalAccountId,displayName:row.displayName,version:row.version,
    lastCheckedAt:iso(row.lastCheckedAt),updatedAt:iso(row.updatedAt),publishingPermissionVerified:false,tokenExpiresAt:null});
export function createSocial(db,auth,secret,{verify=createProvider(),clock=()=>new Date(),executionEnabled=false}={}){
    const vault=createVault(secret);
    const privileged=async(tx,claims)=>{const user=await auth.current(claims,tx);if(!admin(user))throw new AuthError(403,'FORBIDDEN','Administrator access is required.');return user;};
    async function current(tx,platform,version,withCredential=false){
        if(!supported(platform))throw new AuthError(400,'SOCIAL_MANUAL_ONLY','This channel is manual-only.');
        const row=await tx.socialConnection.findUnique({where:{platformId:platform},...(withCredential?{}:{select:fields})});
        if(!row)throw missing();if(row.version!==version)throw conflict();return row;
    }
    async function save(tx,user,row,data,action){
        const result=await tx.socialConnection.updateMany({where:{platformId:row.platformId,version:row.version},data:{...data,version:{increment:1}}});
        if(result.count!==1)throw conflict();
        await audit(tx,user.id,action,'SocialConnection',row.platformId,{status:data.status});
        const next=await tx.socialConnection.findUnique({where:{platformId:row.platformId},select:fields});
        return view(next);
    }
    return {
        async list(claims){return transaction(db,async tx=>{
            await privileged(tx,claims);
            const rows=await tx.socialConnection.findMany({select:fields,orderBy:{platformId:'asc'}});
            return {items:[...rows.map(view),...MANUAL_PLATFORMS.map(platformId=>({platformId,status:'MANUAL_ONLY',publishingPermissionVerified:false}))],externalPublishingEnabled:executionEnabled};
        });},
        async connect(claims,platform,{version,expectedIdentity,accessToken}){
            // Validate authorization and version before any token leaves this computer.
            await transaction(db,async tx=>{await privileged(tx,claims);await current(tx,platform,version);});
            const identity=await verify(platform,accessToken,expectedIdentity);
            if(!expectedMatches(platform,expectedIdentity,identity))throw new AuthError(422,'SOCIAL_IDENTITY_MISMATCH','The provider returned a different account. Verify the account ID or handle.');
            const encryptedToken=vault.seal(platform,identity.externalAccountId,accessToken);
            return transaction(db,async tx=>{
                const user=await privileged(tx,claims),row=await current(tx,platform,version);
                return save(tx,user,row,{...identity,encryptedToken,status:'VERIFIED',lastCheckedAt:clock()},'SOCIAL_CONNECTED');
            });
        },
        async recheck(claims,platform,version){
            const row=await transaction(db,async tx=>{await privileged(tx,claims);return current(tx,platform,version,true);});
            if(!row.encryptedToken||!row.externalAccountId)throw new AuthError(409,'SOCIAL_DISCONNECTED','Connect an authorized access token first.');
            let data;
            try{
                let token;
                try{token=vault.open(platform,row.externalAccountId,row.encryptedToken);}
                catch{throw new AuthError(422,'SOCIAL_REAUTHORIZE','Reconnect the credential after installation-key rotation.');}
                const identity=await verify(platform,token,row.externalAccountId);
                if(identity.externalAccountId!==row.externalAccountId)throw new AuthError(422,'SOCIAL_REAUTHORIZE','Provider account identity changed. Reconnect the account.');
                data={displayName:identity.displayName,status:'VERIFIED',lastCheckedAt:clock()};
            }catch(error){
                // Only sanitized provider classes influence the status. Keep ciphertext to
                // permit a retry after a transient outage; never claim continuing validity.
                data={status:['SOCIAL_REAUTHORIZE','SOCIAL_IDENTITY_MISMATCH'].includes(error?.code)?'REAUTH_REQUIRED':'UNAVAILABLE',lastCheckedAt:clock()};
            }
            return transaction(db,async tx=>{
                const user=await privileged(tx,claims),latest=await current(tx,platform,version);
                return save(tx,user,latest,data,'SOCIAL_RECHECKED');
            });
        },
        async disconnect(claims,platform,version){return transaction(db,async tx=>{
            const user=await privileged(tx,claims),row=await current(tx,platform,version);
            return save(tx,user,row,{externalAccountId:null,displayName:null,encryptedToken:null,status:'DISCONNECTED',lastCheckedAt:null},'SOCIAL_DISCONNECTED');
        });}
    };
}
