// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AdminDashboard from "@/components/admin/AdminDashboard";
import { adminService } from "@/services/adminService";
import { supabase } from "@/lib/supabase";

vi.mock("@/lib/supabase", () => ({
  supabase: { auth: { getUser: vi.fn().mockResolvedValue({ data: { user: null } }) }, from: vi.fn() }
}));

vi.mock("@/services/adminService", () => ({
  adminService: {
    list: vi.fn(),
    removeMany: vi.fn(),
  }
}));

// Журналът: select → order → limit; insert не бива да се вика от клиента.
const auditBuilder = () => {
  const builder = {
    select: vi.fn(() => builder),
    order: vi.fn(() => builder),
    limit: vi.fn().mockResolvedValue({ data: [], error: null }),
    insert: vi.fn(),
  };
  return builder;
};

describe("AdminDashboard", () => {
  afterEach(cleanup);

  beforeEach(() => {
    vi.clearAllMocks();
    adminService.list.mockResolvedValue({
      items: [{ id: 1, university_name: "Test Uni" }],
      total: 1,
      page: 0,
      pages: 1
    });
  });

  it("renders sidebar with tables and main heading", async () => {
    render(
      <MemoryRouter>
        <AdminDashboard />
      </MemoryRouter>
    );

    expect(screen.getByText(/Admin Panel/i)).toBeTruthy();
  });

  it("handles pagination clicks", async () => {
    // Initial load: Page 0
    adminService.list.mockResolvedValue({
      items: Array.from({ length: 10 }, (_, i) => ({ id: i + 1, name: `Item ${i + 1}` })),
      total: 15,
      page: 0,
      pages: 2
    });

    render(
      <MemoryRouter>
        <AdminDashboard />
      </MemoryRouter>
    );

    await waitFor(() => expect(adminService.list).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ page: 0 })));

    // Click next page
    const nextBtns = screen.getAllByText(/Следваща/i);
    const nextBtn = nextBtns[nextBtns.length - 1]; // Pick the last one (usually pagination)
    
    // Update mock for next page
    adminService.list.mockResolvedValue({
      items: Array.from({ length: 5 }, (_, i) => ({ id: i + 11, name: `Item ${i + 11}` })),
      total: 15,
      page: 1,
      pages: 2
    });

    fireEvent.click(nextBtn);

    await waitFor(() => expect(adminService.list).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ page: 1 })));
  });

  it("deletes without writing the audit entry from the browser", async () => {
    const audit = auditBuilder();
    supabase.from.mockReturnValue(audit);
    adminService.removeMany.mockResolvedValue(undefined);
    window.confirm = vi.fn(() => true);

    const { container } = render(
      <MemoryRouter>
        <AdminDashboard />
      </MemoryRouter>
    );
    await screen.findByText("Test Uni");

    fireEvent.click(container.querySelector("thead input[type=checkbox]"));
    fireEvent.click(screen.getByRole("button", { name: /Изтрий избраните/i }));

    await waitFor(() => expect(adminService.removeMany).toHaveBeenCalledWith(expect.any(String), "id", [1]));
    // Одитният запис идва от тригера в същата транзакция — клиентът само презарежда журнала.
    await waitFor(() => expect(audit.limit.mock.calls.length).toBeGreaterThanOrEqual(2));
    expect(audit.insert).not.toHaveBeenCalled();
  });
});
