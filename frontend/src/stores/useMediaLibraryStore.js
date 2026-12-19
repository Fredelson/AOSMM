/** Step 9.2: shared persistent library with session fallback and serialized writes. */
import { create } from "zustand";
import { createSqlMediaStore } from "./sqlWorkspaceStores";
import { getFileKey, validateMediaFile } from "../utils/mediaUtils";
import { CONTENT_TYPES } from "../constants/contentTypes";
import { readMedia, saveMedia, editMedia } from "../utils/mediaDatabase";

import { announce } from "../utils/localSync";

let queue = Promise.resolve();
const pending = new Map();
const valid = file => !validateMediaFile(file, CONTENT_TYPES.POST);
function merge(files) {
    return [...new Map(files.filter(valid).map(file => [getFileKey(file), file])).values()];
}
export const createLocalMediaStore = () => create((set, get) => ({
    files: [], records: [], status: "loading", error: "",
    // Serialize hydration and writes, including retries. Keep unsaved files in memory.
    hydrate: () => {
        set({ status: "loading", error: "" });
        queue = queue.then(async () => {
            try {
                if (pending.size) {
                    const batch = [...pending.values()];
                    await saveMedia(batch);
                    announce("media");
                    for (const record of batch) pending.delete(record.id);
                }
                const records = await readMedia();
                const restored = records.map(record => record.file instanceof File ? record.file : new File([record.file], record.name, { type: record.type, lastModified: record.lastModified }));
                set(() => ({ records, files: merge([...restored, ...[...pending.values()].map(record => record.file)]), status: pending.size ? "loading" : "ready", error: "" }));
            } catch (error) {
                set({ status: "error", error: error?.message || "Media storage unavailable." });
            }
        });
        return queue;
    },
    // Serialize edits with imports. Original File identity remains stable for saved posts.
    editRecords: (ids, name) => {
        set({ status: "loading", error: "" });
        const operation = queue.then(async () => {
            await editMedia(ids, name);
            announce("media");
            const records = await readMedia();
            const restored = records.map(r => r.file instanceof File ? r.file : new File([r.file], r.name, { type: r.type, lastModified: r.lastModified }));
            set({ records, files: merge([...restored, ...[...pending.values()].map(r => r.file)]), status: "ready" });
        });
        queue = operation.catch(error => set({ status: "error", error: error.message }));
        return operation;
    },
    addFiles: incoming => {
        const accepted = merge(incoming);
        const existing = new Set(get().files.map(getFileKey));
        for (const file of accepted) {
            const id = getFileKey(file);
            if (!existing.has(id)) pending.set(id, { id, file, name: file.name, type: file.type, size: file.size, lastModified: file.lastModified, uploadedAt: new Date().toISOString() });
        }
        set(state => ({ files: merge([...state.files, ...accepted]) }));
        return get().hydrate();
    },
}));
const useMediaLibraryStore=createSqlMediaStore();
export default useMediaLibraryStore;
