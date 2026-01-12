import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { vi } from "vitest";
import AutoSort from "../AutoSort";
import { previewAutoSort } from "../../api/inbox";

vi.mock("../../api/inbox", () => ({
  previewAutoSort: vi.fn(),
  applyAutoSort: vi.fn(),
  resolveAutoSortApply: vi.fn(),
  undoAutoSort: vi.fn(),
}));

const previewAutoSortMock = vi.mocked(previewAutoSort);

const basePreview = {
  plan_id: "plan-1",
  created_at: "2024-01-01T00:00:00Z",
  summary: { ready: 0, needs_review: 0, no_changes: 0 },
};

function renderAutoSort() {
  return render(
    <MemoryRouter initialEntries={["/auto-sort"]}>
      <AutoSort token="test-token" />
    </MemoryRouter>
  );
}

beforeEach(() => {
  previewAutoSortMock.mockReset();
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

  renderAutoSort();

  expect(await screen.findByRole("button", { name: "Разрулить" })).toBeInTheDocument();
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

  renderAutoSort();

  const resolveBtn = await screen.findByRole("button", { name: "Разрулить" });
  await userEvent.setup().click(resolveBtn);

  expect(await screen.findByLabelText("Основной домен")).toBeInTheDocument();
  expect(screen.getByLabelText("Правило")).toBeInTheDocument();
});
