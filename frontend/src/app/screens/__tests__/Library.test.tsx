import { act, render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { vi } from "vitest";
import Library from "../Library";
import { listNotes } from "../../api/notes";

vi.mock("../../api/notes", () => ({
  listNotes: vi.fn(),
}));

const listNotesMock = vi.mocked(listNotes);

describe("Library", () => {
  test("loads with status from URL", async () => {
    vi.useFakeTimers();
    listNotesMock.mockResolvedValueOnce({
      items: [],
      total: 0,
      page: 1,
      page_size: 30,
    });

    render(
      <MemoryRouter initialEntries={["/library?status=archived"]}>
        <Library token="test-token" />
      </MemoryRouter>
    );

    await act(async () => {
      await vi.runAllTimersAsync();
    });

    expect(listNotesMock).toHaveBeenCalled();
    const [params] = listNotesMock.mock.calls[0];
    expect(params.status).toBe("archived");
    vi.useRealTimers();
  });
});
