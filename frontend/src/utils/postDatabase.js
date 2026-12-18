/** IndexedDB stores structured-cloned File objects without base64 conversion. */
function openDatabase() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open("aosmm-posts", 1);
        request.onupgradeneeded = () => request.result.createObjectStore("posts", { keyPath: "id" });
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
        request.onblocked = () => reject(new Error("Close other AOSMM tabs and retry."));
    });
}
/** Resolve only after the transaction commits; always close the connection. */
async function transaction(mode, operation) {
    const db = await openDatabase();
    try {
        return await new Promise((resolve, reject) => {
            const tx = db.transaction("posts", mode);
            const request = operation(tx.objectStore("posts"));
            tx.oncomplete = () => resolve(request.result);
            tx.onabort = () => reject(tx.error || new Error("Storage transaction aborted."));
            tx.onerror = () => reject(tx.error || new Error("Storage failed."));
        });
    } finally { db.close(); }
}
export const readPosts = () => transaction("readonly", store => store.getAll());
/** Atomically update the latest record; reject stale schedules and statuses. */
export async function updatePostSchedule(id, expected, transform) {
    const db = await openDatabase();
    try {
        return await new Promise((resolve, reject) => {
            const tx = db.transaction("posts", "readwrite");
            const store = tx.objectStore("posts");
            let updated, failure;
            tx.oncomplete = () => resolve(updated);
            tx.onabort = () => reject(failure || tx.error || new Error("Rescheduling aborted."));
            const request = store.get(id);
            request.onsuccess = () => {
                try {
                    const post = request.result;
                    if (!post || post.updatedAt !== expected.updatedAt || post.scheduledAt !== expected.scheduledAt || post.status !== expected.status) throw new Error("Post changed. Refresh and try again.");
                    updated = transform(post);
                    store.put(updated);
                } catch (error) { failure = error; tx.abort(); }
            };
        });
    } finally { db.close(); }
}
export const writePost = post => transaction("readwrite", store => store.add(post));
/** Delete or update a batch atomically, rejecting stale records. */
export async function mutatePosts(expected, transform) {
    const db = await openDatabase();
    try { return await new Promise((resolve, reject) => {
        const tx = db.transaction("posts", "readwrite");
        const store = tx.objectStore("posts");
        let failure;
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(failure || tx.error || new Error("Post update aborted."));
        for (const old of expected) {
            const request = store.get(old.id);
            request.onsuccess = () => {
                try {
                    const current = request.result;
                    if (!current || current.updatedAt !== old.updatedAt || current.status !== old.status || current.scheduledAt !== old.scheduledAt) throw new Error("Post changed. Refresh and retry.");
                    const next = transform(current);
                    if (next === null) store.delete(current.id);
                    else store.put(next);
                } catch (error) { failure = error; tx.abort(); }
            };
        }
    }); } finally { db.close(); }
}

/** Insert a recurrence batch only if the source snapshot is still current.
 * Store.add rejects an existing occurrence ID and aborts the whole batch. */
export async function insertRepeats(expected, records) {
    const db=await openDatabase();
    try {
        return await new Promise((resolve,reject)=>{
            const tx=db.transaction("posts","readwrite"),store=tx.objectStore("posts");
            let failure;
            tx.oncomplete=()=>resolve(records);
            tx.onabort=()=>reject(failure||tx.error||new Error("Repeat batch aborted."));
            const request=store.get(expected.id);
            request.onsuccess=()=>{
                const p=request.result;
                if(!p||p.updatedAt!==expected.updatedAt||p.status!==expected.status||p.scheduledAt!==expected.scheduledAt){
                    failure=new Error("Source post changed. Refresh and retry.");tx.abort();return;
                }
                try {for(const record of records)store.add(record);} catch(e){failure=e;tx.abort();}
            };
        });
    }finally{db.close();}
}
