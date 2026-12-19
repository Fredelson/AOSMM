/** Local media preflight: dimensions are descriptive, not API acceptance claims. */
import { mediaBlob } from "../../api/workspace";
import { useEffect,useState } from "react";
import { Box,Typography } from "@mui/material";
import { useWatch } from "react-hook-form";
import { getFileKey,getMediaType,formatFileSize } from "../../utils/mediaUtils";
function FileInfo({file}) {
    const [result,setResult]=useState(null);
    useEffect(()=>{
        let active=true,dispose=()=>{};
        const finish=text=>{if(active)setResult({file,text});};
        mediaBlob(file).then(blob=>{if(!active)return;
        if(getMediaType(file)==="image"){
            createImageBitmap(blob).then(bitmap=>{finish(`${bitmap.width} × ${bitmap.height} px`);bitmap.close();}).catch(()=>finish("Dimensions unavailable"));
        } else if(getMediaType(file)==="video"){
            const url=URL.createObjectURL(blob),video=document.createElement("video");
            video.preload="metadata"; video.onloadedmetadata=()=>finish(`${video.videoWidth} × ${video.videoHeight} px · ${Number.isFinite(video.duration)?video.duration.toFixed(1)+" s":"duration unavailable"}`);
            video.onerror=()=>finish("Video metadata unavailable"); video.src=url;
            dispose=()=>{video.onloadedmetadata=null;video.onerror=null;video.removeAttribute("src");video.load();URL.revokeObjectURL(url);};
        }
        }).catch(()=>finish("Media unavailable"));
        return()=>{active=false;dispose();};
    },[file]);
    return <Typography variant="caption" sx={{display:"block",overflowWrap:"anywhere"}}>{file.name} · {formatFileSize(file.size)} · {result?.file===file?result.text:"Checking metadata…"}</Typography>;
}
export default function MediaPreflight({control}) {
    const files=useWatch({control,name:"media"})||[];
    if(!files.length)return null;
    return <Box sx={{p:1.5,border:1,borderColor:"divider",borderRadius:2}}><Typography variant="subtitle2">Media preflight</Typography>{files.map(file=><FileInfo key={getFileKey(file)} file={file}/>)}<Typography variant="caption" color="text.secondary">Original files are preserved. Platform-specific dimensions, codecs and account restrictions must be rechecked by the backend.</Typography></Box>;
}
