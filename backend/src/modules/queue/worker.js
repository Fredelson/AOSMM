/** Non-overlapping worker timer; stops before DB shutdown. The queue tick is local; the separate execution tick owns any network writes. */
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
