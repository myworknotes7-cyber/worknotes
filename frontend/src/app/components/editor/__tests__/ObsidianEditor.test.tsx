import { beforeAll, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ObsidianEditor from "../ObsidianEditor";

beforeAll(() => {
  if (typeof (globalThis as any).ResizeObserver === "undefined") {
    (globalThis as any).ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }

  if (typeof Range !== "undefined") {
    if (!Range.prototype.getClientRects) {
      Range.prototype.getClientRects = () => [] as any;
    }
    if (!Range.prototype.getBoundingClientRect) {
      Range.prototype.getBoundingClientRect = () =>
        ({ x: 0, y: 0, width: 0, height: 0, top: 0, left: 0, right: 0, bottom: 0 } as any);
    }
  }
});

describe("ObsidianEditor", () => {
  it("renders and triggers onChange when typing", async () => {
    const onChange = vi.fn();
    render(<ObsidianEditor mode="md" value="hello" onChange={onChange} />);

    const root = screen.getByTestId("doc-editor");
    const content = root.querySelector(".cm-content") as HTMLElement;
    expect(content).toBeTruthy();

    const user = userEvent.setup();
    await user.click(content);
    await user.keyboard("!");

    await waitFor(() => {
      expect(onChange).toHaveBeenCalled();
      const last = onChange.mock.calls.at(-1)?.[0] as string;
      expect(last).toContain("!");
    });
  });

  it("applies bold hotkey and opens search", async () => {
    const onChange = vi.fn();
    render(<ObsidianEditor mode="md" value="" onChange={onChange} />);

    const root = screen.getByTestId("doc-editor");
    const content = root.querySelector(".cm-content") as HTMLElement;
    const user = userEvent.setup();

    await user.click(content);
    await user.keyboard("{Control>}b{/Control}");

    await waitFor(() => {
      const last = onChange.mock.calls.at(-1)?.[0] as string;
      expect(last).toContain("**");
    });

    await user.keyboard("{Control>}f{/Control}");
    await waitFor(() => {
      expect(document.querySelector(".cm-panels")).toBeTruthy();
    });
  });
});
