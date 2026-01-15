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
  listNotesMock.mockResolvedValue({ items: [], total: 0, page: 1, page_size: 50 });
});

test("shows Resolve button for conflict_reason item outside needs_review", async () => {
  previewAutoSortMock.mockResolvedValueOnce({
    ...basePreview,
    summary: { ready: 1, needs_review: 0, no_changes: 0 },
    items: [
      {
        note_id: 101,
        primary_domain: "example.com",
        conflict_reason: "MULTI_RULE",
        needs_review: false,
      },
    ],
  });

  renderProcess();

  expect(await screen.findByTestId("manual-resolve-101")).toBeInTheDocument();
});

test("clicking Resolve opens modal with domain and rule controls", async () => {
  previewAutoSortMock.mockResolvedValueOnce({
    ...basePreview,
    summary: { ready: 0, needs_review: 1, no_changes: 0 },
    items: [
      {
        note_id: 202,
        primary_domain: "example.com",
        candidates_domains: ["example.com"],
        candidate_rules: [
          { rule_id: "10", match_domain: "example.com", tags: ["#t"] },
        ],
        conflict_reason: "MULTI_RULE",
        needs_review: true,
      },
    ],
  });

  renderProcess();

  const resolveBtn = await screen.findByTestId("manual-resolve-202");
  await userEvent.setup().click(resolveBtn);

  expect(await screen.findByTestId("resolve-domain-select")).toBeInTheDocument();
  expect(screen.getByTestId("resolve-rule-select")).toBeInTheDocument();
});
