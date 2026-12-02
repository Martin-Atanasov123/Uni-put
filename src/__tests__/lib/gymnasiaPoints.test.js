import { describe, it, expect } from "vitest";
import { normalizePoints, sanitizeInputs, computeBal, DIPLOMA_SUBJECTS } from "@/lib/gymnasiaScore";

describe("normalizePoints", () => {
    it("приема 0–100, дроби и запетая", () => {
        expect(normalizePoints("0")).toBe("0");
        expect(normalizePoints("100")).toBe("100");
        expect(normalizePoints("88,5")).toBe("88.5");
        expect(normalizePoints("92.")).toBe("92.");
        expect(normalizePoints("")).toBe("");
    });
    it("отказва над 100, отрицателни, букви и дълги дроби", () => {
        for (const bad of ["101", "150", "1000", "100.5", "-1", "abc", "1e3", "50.125"]) {
            expect(normalizePoints(bad)).toBeNull();
        }
    });
});

describe("sanitizeInputs", () => {
    it("маха запазени невалидни точки, но пази оценките", () => {
        expect(sanitizeInputs({ nvo_bel: "150", nvo_mat: "77", ability_ii: "-3", dipl_bel: "6" }))
            .toEqual({ nvo_mat: "77", dipl_bel: "6" });
    });
});

describe("оценка по музика", () => {
    it("има поле и паралелка с dipl_muz се изчислява", () => {
        expect(DIPLOMA_SUBJECTS.some((s) => s.key === "dipl_muz")).toBe(true);
        const cls = { coefficients: [{ alternatives: [{ key: "nvo_bel", coef: 1 }] }, { alternatives: [{ key: "dipl_muz", coef: 1 }] }] };
        expect(computeBal(cls, { nvo_bel: "80", dipl_muz: "6" }).bal).toBe(130);
    });
});
