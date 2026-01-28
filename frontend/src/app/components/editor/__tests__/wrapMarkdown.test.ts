import { describe, expect, it } from "vitest";
import { wrapSelection } from "../wrapMarkdown";

describe("wrapSelection", () => {
  it("wraps selected text", () => {
    const res = wrapSelection("hello", 1, 4, "**");
    expect(res.nextText).toBe("h**ell**o");
    expect(res.nextSelStart).toBe(3);
    expect(res.nextSelEnd).toBe(6);
  });

  it("inserts markers with cursor between when no selection", () => {
    const res = wrapSelection("hello", 5, 5, "_");
    expect(res.nextText).toBe("hello__");
    expect(res.nextSelStart).toBe(6);
    expect(res.nextSelEnd).toBe(6);
  });
});
