import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { vi } from "vitest";
import ProcessInbox from "../ProcessInbox";
import { previewAutoSort, ignoreAutoSort } from "../../api/inbox";
import { listNotes, archiveNote } from "../../api/notes";
import { addTag } from "../../api/tags";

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
const ignoreAutoSortMock = vi.mocked(ignoreAutoSort);
const archiveNoteMock = vi.mocked(archiveNote);
const addTagMock = vi.mocked(addTag);

const basePreview = {
  plan_id: "plan-1",
  created_at: "2024-01-01T00:00:00Z",
  summary: { ready: 0, needs_review: 0, no_changes: 0 },
};

function makeItems(ids: number[], extra?: Partial<any>) {
  return ids.map((id) => ({
    note_id: id,
    matched_rule: null,
    selected_rule_id: null,
    ...(extra ?? {}),
  }));
}

function primePreview(ids: number[]) {
  previewAutoSortMock.mockResolvedValue({
    ...basePreview,
    items: makeItems(ids),
  });

  listNotesMock.mockResolvedValue({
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

function setScrollY(value: number) {
  Object.defineProperty(window, "scrollY", {
    value,
    writable: true,
    configurable: true,
  });
}

beforeEach(() => {
  previewAutoSortMock.mockReset();
  listNotesMock.mockReset();
  ignoreAutoSortMock.mockReset();
  archiveNoteMock.mockReset();
  addTagMock.mockReset();
  setScrollY(0);
});

test("undo appears after ignore and reverts on click", async () => {
  primePreview([101]);
  ignoreAutoSortMock.mockResolvedValue({ ok: true });
  renderProcess();

  const user = userEvent.setup();
  await user.click(await screen.findByTestId("manual-ignore-101"));
  await expect(screen.findByTestId("toast-undo")).resolves.toBeInTheDocument();

  await user.click(screen.getByTestId("toast-undo"));

  await waitFor(() => {
    expect(ignoreAutoSortMock).toHaveBeenCalledWith("test-token", { note_id: 101, ignored: false });
  });
});

test("archive confirmation is shown and archive runs on confirm", async () => {
  primePreview([201]);
  archiveNoteMock.mockResolvedValue();
  renderProcess();

  const user = userEvent.setup();
  await user.click(await screen.findByTestId("manual-item-checkbox-201"));
  await user.click(screen.getByTestId("selection-archive"));

  await expect(screen.findByTestId("manual-confirm-archive")).resolves.toBeInTheDocument();
  await user.click(screen.getByTestId("manual-confirm-archive-confirm"));

  await waitFor(() => {
    expect(archiveNoteMock).toHaveBeenCalledWith("test-token", 201);
  });
});

test("bulk tag errors surface report and keep failed selection", async () => {
  primePreview([301, 302]);
  addTagMock.mockImplementation((token, noteId) => {
    if (noteId === 302) return Promise.reject(new Error("boom"));
    return Promise.resolve({ ok: true } as any);
  });
  renderProcess();

  const user = userEvent.setup();
  await user.click(await screen.findByTestId("manual-item-checkbox-301"));
  await user.click(await screen.findByTestId("manual-item-checkbox-302"));
  await user.click(screen.getByTestId("selection-tag"));

  const input = await screen.findByTestId("manual-tag-input");
  await user.clear(input);
  await user.type(input, "work");
  await user.click(screen.getByTestId("manual-tag-apply"));

  await expect(screen.findByTestId("bulk-report")).resolves.toBeInTheDocument();
  expect(screen.getByTestId("manual-item-checkbox-302")).toBeChecked();
});

test("virtualization skips items outside viewport after scroll", async () => {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
    x: 0,
    y: -5000,
    width: 1000,
    height: 1000,
    top: -5000,
    left: 0,
    right: 1000,
    bottom: -4000,
    toJSON: () => {},
  } as DOMRect);

  primePreview(Array.from({ length: 120 }, (_, i) => i + 1));
  renderProcess();

  setScrollY(10000);
  act(() => {
    fireEvent.scroll(window);
  });

  await waitFor(() => {
    expect(screen.queryByTestId("manual-item-1")).toBeNull();
    expect(screen.getByTestId("manual-item-30")).toBeInTheDocument();
  });
});

test("load more requests next preview page", async () => {
  const firstBatch = makeItems(Array.from({ length: 60 }, (_, i) => i + 1));
  const secondBatch = makeItems(Array.from({ length: 120 }, (_, i) => i + 1));
  previewAutoSortMock
    .mockResolvedValueOnce({ ...basePreview, items: firstBatch })
    .mockResolvedValueOnce({ ...basePreview, items: secondBatch });
  listNotesMock.mockResolvedValue({
    items: [],
    total: 0,
    page: 1,
    page_size: 50,
  });

  renderProcess();
  const loadMore = await screen.findByTestId("manual-load-more");
  await userEvent.click(loadMore);

  await waitFor(() => {
    const calls = previewAutoSortMock.mock.calls.map((call) => call[1]);
    const hasOffsetCall = calls.some((body) => body && body.offset === 60 && body.limit === 60);
    const hasBiggerLimit = calls.some((body) => body && body.limit === 120);
    expect(hasOffsetCall || hasBiggerLimit).toBe(true);
  });
});
