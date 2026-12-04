// @vitest-environment happy-dom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Dormitories from "@/components/Dormitories/Dormitories";
import { getAllDormitories } from "@/lib/api";

vi.mock("@/lib/api", () => ({ getAllDormitories: vi.fn() }));
vi.mock("@/components/common/Seo", () => ({ default: () => null }));

vi.mock("motion/react", async () => {
  const React = await import("react");
  const Motion = React.forwardRef(function Motion({ children, initial, animate, variants, transition, whileHover, ...props }, ref) {
    void initial; void animate; void variants; void transition; void whileHover;
    return <div ref={ref} {...props}>{children}</div>;
  });
  return { m: new Proxy({}, { get: () => Motion }) };
});

const dorms = [
  { id: "1", university_id: "Софийски университет", city: "София", block_number: "1" },
  { id: "2", university_id: "Технически университет", city: "София", block_number: "2" },
];

describe("Dormitories filters", () => {
  beforeEach(() => getAllDormitories.mockResolvedValue(dorms));

  it("keeps cards visible after switching between universities", async () => {
    render(<Dormitories />);

    const select = await screen.findByRole("combobox");
    fireEvent.change(select, { target: { value: "Софийски университет" } });
    await waitFor(() => expect(screen.getByRole("heading", { level: 3, name: "1" })).toBeTruthy());
    expect(screen.queryByRole("heading", { level: 3, name: "2" })).toBeNull();

    fireEvent.change(select, { target: { value: "Технически университет" } });
    await waitFor(() => expect(screen.getByRole("heading", { level: 3, name: "2" })).toBeTruthy());
    expect(screen.queryByRole("heading", { level: 3, name: "1" })).toBeNull();
  });
});
