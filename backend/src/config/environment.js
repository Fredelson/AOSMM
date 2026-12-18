/** Validate only known local settings. Never print raw environment variables. */
import { z } from "zod";

const defaults = Object.freeze({
    host: "127.0.0.1",
    port: "4000",
    origins: "http://localhost:5173,http://127.0.0.1:5173",
    logLevel: "info",
    rateLimit: "120",
    shutdownTimeout: "10000"
});

// A decimal integer parser: rejects whitespace, fractions and scientific notation.
const integerText = (min,max) => z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(min).max(max));
const originList = z.string().transform(value => [...new Set(value.split(",").map(x=>x.trim()))]).superRefine((values,context)=>{
    if (!values.length || values.some(value=>{
        try {
            const url = new URL(value);
            // Explicit local origins only; "*" and "null" are intentionally invalid.
            return url.origin !== value || url.protocol !== "http:" || !["localhost","127.0.0.1"].includes(url.hostname) || !url.port;
        } catch { return true; }
    })) context.addIssue({code:"custom",message:"Use explicit local HTTP origins including ports."});
});

const schema = z.object({
    host: z.literal("127.0.0.1"),
    port: integerText(1,65535),
    origins: originList,
    logLevel: z.enum(["error","warn","info","debug","silent"]),
    rateLimit: integerText(1,10000),
    shutdownTimeout: integerText(1000,30000)
});

export function readConfig(env = process.env) {
    const result = schema.safeParse({
        host: env.AOSMM_HOST ?? defaults.host,
        port: env.AOSMM_PORT ?? defaults.port,
        origins: env.AOSMM_FRONTEND_ORIGINS ?? defaults.origins,
        logLevel: env.AOSMM_LOG_LEVEL ?? defaults.logLevel,
        rateLimit: env.AOSMM_RATE_LIMIT ?? defaults.rateLimit,
        shutdownTimeout: env.AOSMM_SHUTDOWN_TIMEOUT_MS ?? defaults.shutdownTimeout
    });
    if (!result.success) {
        const environmentNames = {host:"AOSMM_HOST",port:"AOSMM_PORT",origins:"AOSMM_FRONTEND_ORIGINS",logLevel:"AOSMM_LOG_LEVEL",rateLimit:"AOSMM_RATE_LIMIT",shutdownTimeout:"AOSMM_SHUTDOWN_TIMEOUT_MS"};
        const fields = [...new Set(result.error.issues.map(issue=>environmentNames[issue.path[0]] || "configuration"))];
        throw new Error("Invalid backend configuration: " + fields.join(", "));
    }
    return Object.freeze({...result.data,origins:Object.freeze(result.data.origins)});
}
