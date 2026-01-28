import { EditorView } from "@codemirror/view";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { tags } from "@lezer/highlight";

export const workNotesTheme = EditorView.theme(
  {
    "&": {
      color: "var(--text)",
      backgroundColor: "transparent",
      fontFamily:
        "SF Pro Text, SF Pro Display, Helvetica Neue, Segoe UI Variable, Segoe UI, sans-serif",
      fontSize: "15px",
      lineHeight: "1.6",
    },
    ".cm-editor": {
      backgroundColor: "var(--surface2)",
      borderRadius: "12px",
      border: "1px solid var(--glass-border)",
      boxShadow: "var(--shadow-xs)",
    },
    ".cm-scroller": {
      fontFamily:
        "SF Pro Text, SF Pro Display, Helvetica Neue, Segoe UI Variable, Segoe UI, sans-serif",
      backgroundColor: "var(--surface2)",
    },
    ".cm-content": {
      padding: "18px 16px 20px",
      caretColor: "var(--accent)",
      backgroundColor: "var(--surface2)",
    },
    ".cm-line": {
      padding: "0 2px",
    },
    ".cm-gutters": {
      backgroundColor: "var(--surface2)",
      border: "none",
      color: "var(--muted2)",
    },
    ".cm-activeLine": {
      backgroundColor: "rgba(255,255,255,0.04)",
    },
    ".cm-activeLineGutter": {
      backgroundColor: "transparent",
    },
    ".cm-cursor": {
      borderLeftColor: "var(--accent)",
    },
    ".cm-selectionBackground": {
      backgroundColor: "rgba(90,167,255,0.25)",
    },
    "&.cm-focused": {
      outline: "none",
      boxShadow: "var(--ring)",
      borderRadius: "14px",
    },
    ".cm-panels": {
      backgroundColor: "var(--surface2)",
      color: "var(--text)",
      borderBottom: "1px solid var(--glass-border)",
    },
    ".cm-searchMatch": {
      backgroundColor: "rgba(244,183,64,0.28)",
      border: "1px solid rgba(244,183,64,0.55)",
    },
    ".cm-searchMatch.cm-searchMatch-selected": {
      backgroundColor: "rgba(90,167,255,0.35)",
      border: "1px solid rgba(90,167,255,0.55)",
    },
  },
  { dark: true }
);

const highlightRules = [
  { tag: tags.heading, color: "var(--text)", fontWeight: "700" },
  tags.heading1 ? { tag: tags.heading1, fontSize: "1.6em" } : null,
  tags.heading2 ? { tag: tags.heading2, fontSize: "1.35em" } : null,
  tags.heading3 ? { tag: tags.heading3, fontSize: "1.18em" } : null,
  tags.heading4 ? { tag: tags.heading4, fontSize: "1.08em" } : null,
  { tag: tags.strong, fontWeight: "700", color: "var(--text)" },
  { tag: tags.emphasis, fontStyle: "italic", color: "var(--text)" },
  { tag: tags.quote, color: "var(--muted)" },
  { tag: tags.link, color: "var(--accent)" },
  { tag: tags.url, color: "var(--accent)" },
  { tag: tags.monospace, fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace" },
  { tag: tags.code, color: "var(--text)", backgroundColor: "rgba(255,255,255,0.06)" },
  { tag: tags.keyword, color: "var(--accent)" },
  { tag: tags.list, color: "var(--text)" },
  { tag: tags.strikethrough, textDecoration: "line-through" },
].filter((rule) => {
  const tag = (rule as { tag?: { id?: number } } | null)?.tag;
  return tag && typeof tag.id === "number";
});

export const workNotesHighlight =
  HighlightStyle && typeof HighlightStyle.define === "function"
    ? syntaxHighlighting(HighlightStyle.define(highlightRules))
    : [];
