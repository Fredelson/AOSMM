/** Start a loopback-only HTTP server with explicit timeouts and controlled shutdown. */
import { createServer } from "node:http";
import { createApp } from "../app.js";
import { createLogger } from "../utils/logger.js";
import { readConfig } from "../config/environment.js";

export async function startServer({config=readConfig(),logger=createLogger(config.logLevel),port=config.port,databaseStatus=async()=> "not_configured",auth=null,workspace=null,queue=null,social=null,execution=null,analytics=null,automation=null,ai=null}={}) {
    // Port 0 is a test-only factory override; normal runtime config disallows 0.
    if (config.host !== "127.0.0.1") throw new Error("Only the loopback API bind is supported.");
    const server = createServer(createApp({config,logger,databaseStatus,auth,workspace,queue,social,execution,analytics,automation,ai}));
    server.requestTimeout = 120_000; // bounded 100 MiB local uploads
    server.headersTimeout = 10_000;
    server.keepAliveTimeout = 5_000;
    server.maxHeadersCount = 100;
    await new Promise((resolve,reject)=>{
        const onError = error=>reject(error);
        server.once("error",onError);
        server.listen(port,config.host,()=>{
            server.off("error",onError);
            resolve();
        });
    });
    const address = server.address();
    logger.info("server_started",{host:config.host,port:address.port});
    let stopping;
    function stop() {
        if (!stopping) stopping = new Promise((resolve,reject)=>{
            const timer = setTimeout(()=>server.closeAllConnections(),config.shutdownTimeout);
            timer.unref();
            server.close(error=>{
                clearTimeout(timer);
                if (error) reject(error);
                else resolve();
            });
            server.closeIdleConnections();
        });
        return stopping;
    }
    return {server,url:`http://${config.host}:${address.port}`,stop};
}
