/** Create temporary browser URLs only after mount; release them on change/unmount. */
import { useEffect, useState } from "react";
export default function useMediaObjectUrl(file) {
    const [resource, setResource] = useState(null);
    useEffect(() => {
        if (!(file instanceof Blob)) return;
        let url;
        let active = true;
        try { url = URL.createObjectURL(file); }
        catch { queueMicrotask(() => { if (active) setResource({ file, url: "", failed: true }); }); return; }
        queueMicrotask(() => { if (active) setResource({ file, url, failed: false }); });
        return () => { active = false; URL.revokeObjectURL(url); };
    }, [file]);
    // Never return a URL belonging to an earlier file.
    return resource?.file === file && resource ? resource : { url: "", failed: !(file instanceof Blob) };
}
