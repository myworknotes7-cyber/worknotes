import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { vi } from "vitest";
import ProcessInbox from "../ProcessInbox";
import { previewAutoSort } from "../../api/inbox";
import { listNotes } from "../../api/notes";

vi.mock("../../api/inbox", () => ({
  previewAutoSort: vi.fn(),
  resolveAutoSortApply: vi.fn(),
  ignoreAutoSort: vi.fn(),
}));

vi.mock("../../api/bulk", () => ({
  bulkAddTag: vi.fn(),
  bulkArchive: vi.fn(),
}));

vi.mock("../../api/notes", () => ({
  deleteNote: vi.fn(),
  archiveNote: vi.fn(),
  getNote: vi.fn(),
  listNotes: vi.fn(),
}));

vi.mock("../../api/tags", () => ({
  addTag: vi.fn(),
}));

const previewAutoSortMock = vi.mocked(previewAutoSort);
const listNotesMock = vi.mocked(listNotes);

const basePreview = {
  plan_id: "plan-1",
  created_at: "2024-01-01T00:00:00Z",
  summary: { ready: 0, needs_review: 0, no_changes: 0 },
};

function mockPreview(ids: number[]) {
  previewAutoSortMock.mockResolvedValueOnce({
    ...basePreview,
    items: ids.map((id) => ({
      note_id: id,
      matched_rule: null,
      selected_rule_id: null,
      primary_domain: "example.com",
      detected_urls: ["https://example.com/page"],
      reason: "Domain hint",
    })),
  });

  listNotesMock.mockResolvedValueOnce({
    items: ids.map((id) => ({
      id,
      type: "text",
      text_preview: id === 401 ? "Unified preview text" : `Note ${id}`,
      url: "https://example.com/page",
      created_at: "2024-01-01T00:00:00Z",
      is_pinned: false,
      status: "active",
      tags: [],
      suggested_tag: null,
      suggested_domain: null,
    })),
    total: ids.length,
    page: 1,
    page_size: 50,
  });
}

function renderProcess() {
  return render(
    <MemoryRouter initialEntries={["/process"]}>
      <ProcessInbox token="test-token" />
    </MemoryRouter>
  );
}

beforeEach(() => {
  previewAutoSortMock.mockReset();
  listNotesMock.mockReset();
});

test("label matches across inbox and single focus display", async () => {
  mockPreview([401, 402, 403, 404, 405, 406]);
  renderProcess();

  const user = userEvent.setup();
  const label = await screen.findByTestId("inbox-label-401");
  expect(label).toHaveTextContent("Unified preview text");

  await user.click(screen.getByTestId("manual-resolve-401"));
  expect(await screen.findByText("Ручной разбор")).toBeInTheDocument();
  expect(screen.getByTestId("focus-file-name")).toHaveTextContent("Unified preview text");
});
