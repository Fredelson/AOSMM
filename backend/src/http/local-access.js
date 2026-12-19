/** Host and Origin checks harden the local development boundary.
 * Neither CORS nor a local bind substitutes for future authentication.
 */
import cors from "cors";
import { failure } from "./responses.js";
export function localAccess(config,authenticationEnabled=false) {
    const allowed = new Set(config.origins);
    return [
        (req,res,next)=>{
            // Refuse arbitrary Hostnames (including DNS rebinding-style Host headers).
            const match = /^(localhost|127\.0\.0\.1)(?::(\d{1,5}))?$/i.exec(req.headers.host || "");
            if (!match || (match[2] && Number(match[2]) !== req.socket.localPort)) {
                return failure(req,res,403,"HOST_NOT_ALLOWED","Only the local API address is accepted.");
            }
            const origin = req.get("Origin");
            if (origin !== undefined && !allowed.has(origin)) {
                return failure(req,res,403,"ORIGIN_NOT_ALLOWED","This browser origin is not allowed.");
            }
            next();
        },
        cors({
            origin(origin,callback) {
                // Requests without Origin (e.g. PowerShell) are permitted without CORS headers.
                callback(null,origin !== undefined && allowed.has(origin));
            },
            methods:authenticationEnabled?["GET","HEAD","OPTIONS","POST","PATCH","DELETE"]:["GET","HEAD","OPTIONS"],
            allowedHeaders:authenticationEnabled?["Content-Type","Authorization","X-AOSMM-Request","X-AOSMM-Filename","X-AOSMM-Mime","X-AOSMM-Last-Modified","X-AOSMM-Display-Name"]:["Content-Type"],
            exposedHeaders:["X-Request-Id","RateLimit","RateLimit-Policy","Retry-After"],
            credentials:authenticationEnabled,
            maxAge:600,
            optionsSuccessStatus:204
        })
    ];
}
