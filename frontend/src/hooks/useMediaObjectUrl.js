/** Temporary authenticated media URLs, released on change/unmount. */
import {useEffect,useState} from "react";
import {mediaBlob} from "../api/workspace";
export default function useMediaObjectUrl(file){
    const [resource,setResource]=useState(null);
    useEffect(()=>{
        if(!file)return;
        let url,active=true;
        void mediaBlob(file).then(blob=>{
            if(!active)return;
            url=URL.createObjectURL(blob);
            setResource({file,url,failed:false});
        }).catch(()=>{if(active)setResource({file,url:"",failed:true});});
        return ()=>{active=false;if(url)URL.revokeObjectURL(url);};
    },[file]);
    return resource?.file===file&&resource?resource:{url:"",failed:!file};
}
