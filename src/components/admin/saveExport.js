export async function saveExport(parts, filename, mime) {
    // Open the picker during the click, before the first network request.
    const handle = window.showSaveFilePicker
        ? await window.showSaveFilePicker({ suggestedName: filename })
        : null;
    let writer;
    const chunks = [];
    let bytes = 0;
    try {
        for await (const part of parts) {
            if (handle) {
                writer ??= await handle.createWritable();
                await writer.write(part);
            } else {
                const chunk = new Blob([part]);
                bytes += chunk.size;
                if (bytes > 32 * 1024 * 1024) {
                    throw new Error("За файлове над 32 MB отвори панела в Chrome или Edge на компютър.");
                }
                chunks.push(chunk);
            }
        }
        if (writer) await writer.close();
    } catch (error) {
        if (writer) await writer.abort().catch(() => {});
        throw error;
    }
    if (handle) return Boolean(writer);
    if (!chunks.length) return false;
    const url = URL.createObjectURL(new Blob(chunks, { type: mime }));
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
}
