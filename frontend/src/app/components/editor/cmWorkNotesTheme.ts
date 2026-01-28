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
      fontSize: "16px",
      lineHeight: "1.75",
      letterSpacing: "0.2px",
    },
    ".cm-editor": {
      backgroundColor: "rgba(20,26,34,0.95)",
      backgroundImage:
        "linear-gradient(180deg, rgba(255,255,255,0.05) 0%, rgba(255,255,255,0) 100%)," +
        "radial-gradient(circle at 15% 10%, rgba(255,255,255,0.04), transparent 40%)," +
        "radial-gradient(circle at 85% 0%, rgba(255,255,255,0.03), transparent 45%)",
      borderRadius: "14px",
      border: "1px solid rgba(255,255,255,0.08)",
      boxShadow: "0 10px 26px rgba(0,0,0,0.35)",
    },
    ".cm-scroller": {
      fontFamily:
        "SF Pro Text, SF Pro Display, Helvetica Neue, Segoe UI Variable, Segoe UI, sans-serif",
      backgroundColor: "transparent",
    },
    ".cm-content": {
      padding: "28px 28px 40px",
      caretColor: "var(--accent)",
      backgroundColor: "transparent",
      maxWidth: "780px",
      margin: "0 auto",
    },
    ".cm-content::before": {
      content: '""',
      display: "block",
      height: "8px",
    },
    ".cm-line": {
      padding: "0 6px",
    },
    ".cm-gutters": {
      display: "none",
    },
    ".cm-activeLine": {
      backgroundColor: "rgba(255,255,255,0.02)",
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
