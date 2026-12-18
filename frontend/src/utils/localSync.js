/** Broadcast committed changes across tabs without storing any new user data. */
const channel = typeof BroadcastChannel === "function" ? new BroadcastChannel("aosmm.integration.v1") : null;
export function announce(kind) {
    try { channel?.postMessage(kind); } catch { /* Focus refresh remains available. */ }
}
export function subscribeChanges(listener) {
    const receive = event => listener(event.data);
    channel?.addEventListener("message", receive);
    return () => channel?.removeEventListener("message", receive);
}
