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

test("focus list remove updates count and rows", async () => {
  mockPreview([1, 2, 3, 4, 5, 6]);
  renderProcess();

  const user = userEvent.setup();
  for (const id of [1, 2, 3, 4, 5, 6]) {
    await user.click(await screen.findByTestId(`manual-item-checkbox-${id}`));
  }

  await user.click(screen.getByTestId("selection-focus"));
  expect(await screen.findByTestId("manual-focus-list-count")).toHaveTextContent("Selected: 6");

  await user.click(screen.getByTestId("focus-remove-3"));
  expect(await screen.findByTestId("manual-focus-list-count")).toHaveTextContent("Selected: 5");
  expect(screen.queryByTestId("manual-focus-list-item-3")).toBeNull();
});

test("clear focus list closes focus modal", async () => {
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
});

test("remove current item in player advances focus", async () => {
  mockPreview([21, 22, 23]);
  renderProcess();

  const user = userEvent.setup();
  for (const id of [21, 22, 23]) {
    await user.click(await screen.findByTestId(`manual-item-checkbox-${id}`));
  }

  await user.click(screen.getByTestId("selection-focus"));
  expect(await screen.findByTestId("focus-player")).toBeInTheDocument();
  expect(screen.getByTestId("focus-title")).toHaveTextContent("Focus #21 (1/3)");

  await user.click(screen.getByTestId("focus-remove-current"));
  expect(await screen.findByTestId("focus-title")).toHaveTextContent("Focus #22 (1/2)");
});
