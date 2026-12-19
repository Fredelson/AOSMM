/** Non-overlapping, resumable database scan; never performs social network I/O. */
export function startQueueWorker(queue,logger,interval=10_000){
    let inFlight,stopping=false;
    function tick(){
        if(stopping||inFlight)return;
        inFlight=queue.tick().catch(()=>{logger.warn('queue_tick_failed');}).finally(()=>{inFlight=null;});
    }
    tick();
    const timer=setInterval(tick,interval);timer.unref();
    return {async stop(){stopping=true;clearInterval(timer);await inFlight;}};
}
