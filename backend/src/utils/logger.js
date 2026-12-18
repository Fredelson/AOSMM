/** Structured, minimal console logs. No bodies, headers, query strings or tokens. */
import winston from "winston";
export function createLogger(level = "info") {
    return winston.createLogger({
        level: level === "silent" ? "info" : level,
        silent: level === "silent",
        format: winston.format.combine(winston.format.timestamp(),winston.format.json()),
        transports: [new winston.transports.Console({stderrLevels:["error","warn"]})]
    });
}
