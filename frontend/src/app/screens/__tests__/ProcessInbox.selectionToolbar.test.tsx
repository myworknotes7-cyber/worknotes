import { render, screen, waitFor } from "@testing-library/react";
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

test("selection toolbar stays non-modal while selecting", async () => {
  mockPreview([101, 102, 103]);
  renderProcess();

  const user = userEvent.setup();
  const checkbox1 = await screen.findByTestId("manual-item-checkbox-101");
  const checkbox2 = await screen.findByTestId("manual-item-checkbox-102");

  await user.click(checkbox1);
  expect(await screen.findByTestId("selection-toolbar")).toBeInTheDocument();
  expect(screen.queryByTestId("selection-hint")).toBeNull();

  await user.click(checkbox2);
  expect(screen.getByTestId("manual-item-checkbox-101")).toBeChecked();
  expect(screen.getByTestId("manual-item-checkbox-102")).toBeChecked();
});

test("selection toolbar shows hint when empty", async () => {
  mockPreview([111, 112]);
  renderProcess();

  await waitFor(() => {
    expect(screen.getByTestId("selection-toolbar")).toBeInTheDocument();
  });
  expect(screen.getByTestId("selection-hint")).toBeInTheDocument();
  expect(screen.queryByTestId("action-focus")).toBeNull();
});

test("focus action stays enabled when multiple selected", async () => {
  mockPreview([201, 202, 203]);
  renderProcess();

  const user = userEvent.setup();
  await user.click(await screen.findByTestId("manual-item-checkbox-201"));
  await user.click(await screen.findByTestId("manual-item-checkbox-202"));

  expect(await screen.findByTestId("selection-toolbar")).toBeInTheDocument();
  expect(screen.getByTestId("action-focus")).toBeEnabled();
});

