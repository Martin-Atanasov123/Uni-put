import { describe, it, expect } from "vitest";
import { reportErrorMessage } from "@/lib/reportErrors";

describe("reportErrorMessage", () => {
    it("explains the rate limit in Bulgarian", () => {
        expect(reportErrorMessage({ code: "PT429", message: "report_rate_limited" })).toMatch(/след около час/);
    });

    it("explains an expired session instead of the raw RLS error", () => {
        expect(reportErrorMessage({ code: "42501", message: "new row violates row-level security policy" })).toMatch(/Влез отново/);
    });

    it("never shows the raw database message", () => {
        const msg = reportErrorMessage({ code: "XX000", message: "internal: relation public.reports" });
        expect(msg).not.toMatch(/relation|public\./);
    });
});
