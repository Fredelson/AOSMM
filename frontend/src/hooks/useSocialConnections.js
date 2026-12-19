import {useEffect,useState} from "react";
import {api} from "../auth/session";
export const healthLabels={VERIFIED:"Identity verified",REAUTH_REQUIRED:"Reconnect required",UNAVAILABLE:"Check unavailable",DISCONNECTED:"Not connected",MANUAL_ONLY:"Manual publishing only"};

export function useSocialConnections(enabled=true){
    const [data,setData]=useState(null),[error,setError]=useState("");
    useEffect(()=>{
        if(!enabled)return;
        let active=true;
        const refresh=()=>api("/social").then(result=>{if(active){setData(previous=>({...result,items:result.items.map(row=>{const known=previous?.items.find(item=>item.platformId===row.platformId);return known?.version>row.version?known:row;})}));setError("");}}).catch(e=>{if(active)setError(e.message);});
        void refresh();const t=setInterval(refresh,30000);
        return()=>{active=false;clearInterval(t);};
    },[enabled]);
    return {data,error,setData};
}

