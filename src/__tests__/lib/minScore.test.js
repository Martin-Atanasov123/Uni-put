import { describe, it, expect } from "vitest";
import { isMinComparable } from "@/lib/minScore";

describe("isMinComparable", () => {
    it("сравнява обичаен минимум", () => {
        expect(isMinComparable({ minBall: 22.1 }, 24)).toBe(true);
        expect(isMinComparable({ minBall: 24 }, 24)).toBe(true);
    });
    it("не сравнява минимум над максимума по формулата (СУ Туризъм: 31.48 при 24)", () => {
        expect(isMinComparable({ minBall: 31.48 }, 24)).toBe(false);
    });
    it("без минимум няма сравнение; без максимум не отхвърля", () => {
        expect(isMinComparable(null, 24)).toBe(false);
        expect(isMinComparable({ minBall: 500 }, null)).toBe(true);
    });
});
