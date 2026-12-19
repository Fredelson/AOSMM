/** Step 9.3: derive statistics from committed IndexedDB records. */
import { getMediaType } from "./mediaUtils";

export function calculateMediaStatistics(records) {
    const result = { total: records.length, images: 0, videos: 0, bytes: 0 };
    for (const record of records) {
        // Restore File metadata when the browser returns a Blob instead.
        const file = record.file instanceof File || record.file?.remote ? record.file : new File([record.file], record.name, { type: record.type, lastModified: record.lastModified });
        const type = getMediaType(file);
        if (type === "image") result.images++;
        if (type === "video") result.videos++;
        result.bytes += file.size;
    }
    return result;
}

// Avoid division by zero for an empty library.
export function mediaPercentage(count, total) {
    return total ? `${Number((count / total * 100).toFixed(1))}%` : "0%";
}
