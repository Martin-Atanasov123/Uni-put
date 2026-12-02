// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import SpecialtyCombobox from "@/components/common/SpecialtyCombobox";
import { filterSpecialties } from "@/lib/fuzzySearch";

const NAMES = ["Бизнес информатика", "Информатика", "Информатика и компютърни науки", "Право"];

function Harness({ onSelect }) {
    const [q, setQ] = useState("");
    return <SpecialtyCombobox options={NAMES} value={q} onChange={setQ} onSelect={onSelect} ariaLabel="Специалност" />;
}

describe("SpecialtyCombobox", () => {
    afterEach(cleanup);

    it("подрежда първо имената, които започват с текста", () => {
        expect(filterSpecialties(NAMES, "информатика")).toEqual(["Информатика", "Информатика и компютърни науки", "Бизнес информатика"]);
    });

    it("точното име не се добавя, докато не го избереш", () => {
        const onSelect = vi.fn();
        render(<Harness onSelect={onSelect} />);
        const input = screen.getByRole("combobox");
        fireEvent.focus(input);
        fireEvent.change(input, { target: { value: "Информатика" } });
        expect(onSelect).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole("option", { name: "Информатика и компютърни науки" }));
        expect(onSelect).toHaveBeenCalledWith("Информатика и компютърни науки");
        expect(screen.queryByRole("listbox")).toBeNull();
    });

    it("избира с клавиатура и затваря с Escape", () => {
        const onSelect = vi.fn();
        render(<Harness onSelect={onSelect} />);
        const input = screen.getByRole("combobox");
        fireEvent.focus(input);
        fireEvent.keyDown(input, { key: "ArrowDown" });
        fireEvent.keyDown(input, { key: "Enter" });
        expect(onSelect).toHaveBeenCalledWith("Информатика");
        fireEvent.click(input);
        fireEvent.keyDown(input, { key: "Escape" });
        expect(screen.queryByRole("listbox")).toBeNull();
    });

    it("показва съобщение при липса на съвпадение", () => {
        render(<Harness onSelect={() => {}} />);
        const input = screen.getByRole("combobox");
        fireEvent.focus(input);
        fireEvent.change(input, { target: { value: "щщщщщ" } });
        expect(screen.getByRole("status").textContent).toMatch(/Няма такава специалност/);
    });
});
