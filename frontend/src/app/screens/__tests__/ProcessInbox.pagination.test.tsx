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
  undoAutoSort: vi.fn(),
}));

vi.mock("../../api/notes", () => ({
  deleteNote: vi.fn(),
  archiveNote: vi.fn(),
  unarchiveNote: vi.fn(),
  restoreNote: vi.fn(),
  getNote: vi.fn(),
  listNotes: vi.fn(),
}));

vi.mock("../../api/tags", () => ({
  addTag: vi.fn(),
  removeTag: vi.fn(),
}));

vi.mock("../../api/observedPatterns", () => ({
  getObservedPatternSuggestion: vi.fn().mockResolvedValue(null),
  acceptObservedPattern: vi.fn(),
  dismissObservedPattern: vi.fn(),
  ignoreObservedPattern: vi.fn(),
}));

const previewAutoSortMock = vi.mocked(previewAutoSort);
const listNotesMock = vi.mocked(listNotes);

const basePreview = {
  plan_id: "plan-1",
  created_at: "2024-01-01T00:00:00Z",
  summary: { ready: 0, needs_review: 0, no_changes: 0 },
};

function noteFixture(id: number) {
  return {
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
  };
}

function mockPreview(ids: number[], listIds?: number[]) {
  previewAutoSortMock.mockResolvedValueOnce({
    ...basePreview,
    items: ids.map((id) => ({
      note_id: id,
      matched_rule: null,
      selected_rule_id: null,
    })),
  });

  const noteIds = listIds ?? ids;
  listNotesMock.mockResolvedValueOnce({
    items: noteIds.map((id) => noteFixture(id)),
    total: noteIds.length,
    page: 1,
    page_size: 200,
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

test("load more appends new items and keeps selection", async () => {
  const firstPage = Array.from({ length: 60 }, (_, i) => i + 1);
  const secondPage = Array.from({ length: 60 }, (_, i) => i + 61);

  mockPreview(firstPage, firstPage);
  mockPreview(secondPage, firstPage.concat(secondPage));

  renderProcess();

  const user = userEvent.setup();
  const firstCheckbox = await screen.findByTestId("manual-item-checkbox-1");
  await user.click(firstCheckbox);
  expect(firstCheckbox).toBeChecked();

  const loadMoreButton = await screen.findByTestId("manual-load-more");
  await user.click(loadMoreButton);

  expect(screen.getByTestId("manual-item-checkbox-1")).toBeChecked();

  const calls = previewAutoSortMock.mock.calls.map((call) => call[1]);
  const hasOffsetCall = calls.some((body) => body && body.offset === 60 && body.limit === 60);
  expect(hasOffsetCall).toBe(true);
});
