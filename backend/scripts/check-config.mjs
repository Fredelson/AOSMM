/** Validate actual local environment without printing its contents or secrets. */
import { readConfig } from "../src/config/environment.js";
try{
    const config=readConfig();
    console.log(`PASS: Runtime configuration validated (loopback bind, port ${config.port}, ${config.origins.length} local origin(s)).`);
}catch(error){
    console.error(error.message);process.exitCode=1;
}
