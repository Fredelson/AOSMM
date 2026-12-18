/** Step 9.2: separate persistent media database; never touches saved posts. */
function openDatabase() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open("aosmm-media", 1);
        request.onupgradeneeded = () => {
            if (!request.result.objectStoreNames.contains("media")) request.result.createObjectStore("media", { keyPath: "id" });
        };
        request.onerror = () => reject(request.error);
        request.onblocked = () => reject(new Error("Media database blocked; close other app tabs."));
        request.onsuccess = () => resolve(request.result);
    });
}
// Resolve only after transaction commit, not individual request success.
async function transaction(mode, operation) {
    const db = await openDatabase();
    try {
        return await new Promise((resolve, reject) => {
            const tx = db.transaction("media", mode);
            let result;
            tx.oncomplete = () => resolve(result);
            tx.onabort = () => reject(tx.error || new Error("Media transaction aborted."));
            tx.onerror = () => reject(tx.error || new Error("Media transaction failed."));
            try { operation(tx.objectStore("media"), value => { result = value; }); }
            catch (error) { tx.abort(); reject(error); }
        });
    } finally { db.close(); }
}
export function readMedia() {
    return transaction("readonly", (store, result) => {
        const request = store.getAll();
        request.onsuccess = () => result(request.result);
    });
}
export function saveMedia(records) {
    return transaction("readwrite", store => {
        // Preserve original upload metadata when the same identifier already exists.
        for (const record of records) {
            const request = store.get(record.id);
            request.onsuccess = () => { if (!request.result) store.add(record); };
        }
    });
}
// Modify only existing records; never recreate a deleted record.
export function editMedia(ids, name) {
    return transaction("readwrite", store => {
        for (const id of ids) {
            if (name === undefined) store.delete(id);
            else {
                const request = store.get(id);
                request.onsuccess = () => {
                    if (request.result) store.put({ ...request.result, displayName: name });
                };
            }
        }
    });
}
