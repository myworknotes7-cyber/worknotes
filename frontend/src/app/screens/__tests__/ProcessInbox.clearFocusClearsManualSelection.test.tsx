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
      type: "text",
      text_preview: `Note ${id}`,
      url: null,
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

test("clear focus list also clears manual selection", async () => {
  mockPreview([11, 12, 13, 14, 15, 16]);
  renderProcess();

  const user = userEvent.setup();
  for (const id of [11, 12, 13, 14, 15, 16]) {
    await user.click(await screen.findByTestId(`manual-item-checkbox-${id}`));
  }

  await user.click(screen.getByTestId("selection-focus"));
  expect(await screen.findByTestId("manual-focus")).toBeInTheDocument();

  await user.click(screen.getByTestId("focus-clear-list"));
  expect(screen.queryByTestId("manual-focus")).toBeNull();
  expect(screen.queryByTestId("selection-toolbar")).toBeNull();
  expect(screen.getByTestId("manual-item-checkbox-11")).not.toBeChecked();
  expect(screen.getByTestId("manual-item-checkbox-12")).not.toBeChecked();
});
