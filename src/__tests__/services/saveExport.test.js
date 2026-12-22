import { afterEach, expect, it, vi } from "vitest";
import { saveExport } from "@/components/admin/saveExport";

afterEach(() => vi.unstubAllGlobals());

function mockFile() {
    const writer = { write: vi.fn(), close: vi.fn(), abort: vi.fn().mockResolvedValue(undefined) };
    const createWritable = vi.fn(async () => writer);
    vi.stubGlobal("window", { showSaveFilePicker: vi.fn(async () => ({ createWritable })) });
    return { writer, createWritable };
}

it("writes each chunk before fetching the next one", async () => {
    const { writer } = mockFile();
    async function* rows() {
        yield "first";
        expect(writer.write).toHaveBeenCalledWith("first");
        yield "second";
    }
    expect(await saveExport(rows(), "test.csv", "text/csv")).toBe(true);
    expect(writer.close).toHaveBeenCalledOnce();
});

it("aborts a partial export if a later page fails", async () => {
    const { writer } = mockFile();
    async function* rows() {
        yield "first";
        throw new Error("page unavailable");
    }
    await expect(saveExport(rows(), "test.csv", "text/csv")).rejects.toThrow("page unavailable");
    expect(writer.abort).toHaveBeenCalledOnce();
    expect(writer.close).not.toHaveBeenCalled();
});

it("leaves an existing destination intact for empty CSV", async () => {
    const { createWritable } = mockFile();
    expect(await saveExport([], "empty.csv", "text/csv")).toBe(false);
    expect(createWritable).not.toHaveBeenCalled();
});
