import { act, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { vi } from "vitest";
import Box from "../Box";
import { listNotes } from "../../api/notes";

vi.mock("../../api/notes", () => ({
  archiveNote: vi.fn(),
  deleteNote: vi.fn(),
  restoreNote: vi.fn(),
  unarchiveNote: vi.fn(),
  togglePin: vi.fn(),
  purgeDeleted: vi.fn(),
  listNotes: vi.fn(),
}));

vi.mock("../../api/tags", () => ({
  recentTags: vi.fn(),
}));

vi.mock("../../api/bulk", () => ({
  bulkAddTag: vi.fn(),
  bulkArchive: vi.fn(),
}));

const listNotesMock = vi.mocked(listNotes);

class MockIntersectionObserver {
  observe() {}
  disconnect() {}
  unobserve() {}
}

describe("Box", () => {
  beforeAll(() => {
    (globalThis as any).IntersectionObserver = MockIntersectionObserver;
  });

  afterAll(() => {
    delete (globalThis as any).IntersectionObserver;
  });

  test("archived list shows restore button", async () => {
    vi.useFakeTimers();
    listNotesMock.mockResolvedValueOnce({
      items: [
        {
          id: 10,
          type: "text",
          text_preview: "Archived note",
          url: null,
          file_name: null,
          mime: null,
          created_at: new Date().toISOString(),
          is_pinned: false,
          status: "archived",
          tags: [],
          suggested_tag: null,
          suggested_domain: null,
          content_status: null,
        },
      ],
      total: 1,
      page: 1,
      page_size: 20,
    });

    render(
      <MemoryRouter initialEntries={["/box/archived"]}>
        <Routes>
          <Route path="/box/:id" element={<Box token="test-token" />} />
        </Routes>
      </MemoryRouter>
    );

    await act(async () => {
      await vi.runAllTimersAsync();
    });

    expect(listNotesMock).toHaveBeenCalled();
    expect(screen.getByText("Вернуть")).toBeInTheDocument();
    vi.useRealTimers();
  });
});
