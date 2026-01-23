import { describe, expect, test } from "vitest";
import { getDisplayTitle } from "../noteDisplay";

describe("getDisplayTitle", () => {
  test("strips seed markers and prefixes", () => {
    expect(getDisplayTitle({ text_preview: "[seed] Image drop: IMG_2048.png" })).toBe("IMG_2048.png");
    expect(getDisplayTitle({ text_preview: "seed Backup archive: backup_2024.zip" })).toBe("backup_2024.zip");
  });

  test("prefers file name when present", () => {
    expect(getDisplayTitle({ file_name: "report.pdf", text_preview: "ignored" })).toBe("report.pdf");
  });
});
