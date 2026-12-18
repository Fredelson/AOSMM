/** Refresh time-based views without writing saved data. */
import { useEffect, useState } from "react";
export default function useDubaiClock() {
    const [now,setNow] = useState(Date.now);
    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 30000);
        return () => clearInterval(timer);
    }, []);
    return now;
}
