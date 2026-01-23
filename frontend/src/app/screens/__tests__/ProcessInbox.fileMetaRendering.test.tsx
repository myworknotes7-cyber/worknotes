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
    })),
  });

  listNotesMock.mockResolvedValueOnce({
    items: ids.map((id) => ({
      id,
      type: "document",
      text_preview: id === 701 ? "" : `Note ${id}`,
      url: null,
      file_name: id === 701 ? "report.pdf" : null,
      mime: id === 701 ? "application/pdf" : null,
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

test("file meta renders in inbox and focus views", async () => {
  mockPreview([701, 702, 703, 704, 705, 706]);
  renderProcess();

  const user = userEvent.setup();
  expect(await screen.findByTestId("inbox-label-701")).toHaveTextContent("report.pdf (application/pdf)");

  for (const id of [701, 702, 703, 704, 705, 706]) {
    await user.click(await screen.findByTestId(`manual-item-checkbox-${id}`));
  }

  await user.click(screen.getByTestId("manual-item-701"));
  expect(await screen.findByTestId("focus-list")).toBeInTheDocument();

  await user.click(screen.getByTestId("manual-focus-list-item-701"));
  expect(await screen.findByTestId("focus-player")).toBeInTheDocument();
  expect(screen.getByTestId("focus-subtitle")).toHaveTextContent("report.pdf (application/pdf)");
});
