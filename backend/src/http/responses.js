/** Stable public response envelope. Unexpected errors are intentionally generic. */
export const success = (req,res,data,status=200) => res.status(status).json({ok:true,data,requestId:req.requestId});
export const failure = (req,res,status,code,message) => res.status(status).json({ok:false,error:{code,message},requestId:req.requestId});

export function errorHandler(logger) {
    // Four parameters are required for an Express error middleware.
    return (error,req,res,next)=>{
        if (res.headersSent) return next(error);
        if (error?.type === "entity.parse.failed") return failure(req,res,400,"INVALID_JSON","Request body must contain valid JSON.");
        if (error?.type === "entity.too.large") return failure(req,res,413,"BODY_TOO_LARGE","Request body exceeds the allowed size.");
        if (error?.type === "encoding.unsupported" || error?.type === "charset.unsupported") return failure(req,res,415,"UNSUPPORTED_ENCODING","Request body encoding is not supported.");
        // No exception details: parser errors and future DB exceptions can contain private data.
        logger.error("request_error",{requestId:req.requestId});
        return failure(req,res,500,"INTERNAL_ERROR","An unexpected server error occurred.");
    };
}
