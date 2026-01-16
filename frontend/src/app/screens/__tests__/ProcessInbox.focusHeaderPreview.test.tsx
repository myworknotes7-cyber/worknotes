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

test("focus subtitle matches inbox preview", async () => {
  previewAutoSortMock.mockResolvedValueOnce({
    ...basePreview,
    items: [
      {
        note_id: 10985,
        matched_rule: null,
        selected_rule_id: null,
      },
    ],
  });
  listNotesMock.mockResolvedValueOnce({
    items: [
      {
        id: 10985,
        type: "text",
        text_preview: "Hello world",
        url: null,
        created_at: "2024-01-01T00:00:00Z",
        is_pinned: false,
        status: "active",
        tags: [],
        suggested_tag: null,
        suggested_domain: null,
      },
    ],
    total: 1,
    page: 1,
    page_size: 50,
  });

  renderProcess();

  const user = userEvent.setup();
  await user.click(await screen.findByTestId("manual-open-focus-10985"));

  expect(await screen.findByTestId("focus-subtitle")).toHaveTextContent("Hello world");
});
