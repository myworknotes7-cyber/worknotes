import { useMemo } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { markdown } from "@codemirror/lang-markdown";
import { EditorSelection, EditorState } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { openSearchPanel, search, searchKeymap } from "@codemirror/search";
import { wrapSelection } from "./wrapMarkdown";
import { workNotesHighlight, workNotesTheme } from "./cmWorkNotesTheme";

export type ObsidianEditorProps = {
  mode: "md" | "txt";
  value: string;
  onChange: (value: string) => void;
  readonly?: boolean;
  testId?: string;
};

function makeWrapCommand(marker: string) {
  return (view: EditorView) => {
    const sel = view.state.selection.main;
    const selected = view.state.sliceDoc(sel.from, sel.to);
    const { nextSelStart, nextSelEnd } = wrapSelection(
      view.state.doc.toString(),
      sel.from,
      sel.to,
      marker
    );

    const change = {
      from: sel.from,
      to: sel.to,
      insert: selected ? `${marker}${selected}${marker}` : `${marker}${marker}`,
    };

    const nextSel = EditorSelection.range(nextSelStart, nextSelEnd);
    view.dispatch({ changes: change, selection: nextSel });
    return true;
  };
}

export default function ObsidianEditor({
  mode,
  value,
  onChange,
  readonly = false,
  testId = "doc-editor",
}: ObsidianEditorProps) {
  const extensions = useMemo(() => {
    const exts = [
      workNotesTheme,
      workNotesHighlight,
      EditorView.lineWrapping,
      history(),
      search({ top: true }),
      EditorState.readOnly.of(readonly),
      EditorView.editable.of(!readonly),
      keymap.of([
        { key: "Mod-b", run: makeWrapCommand("**") },
        { key: "Mod-i", run: makeWrapCommand("_") },
        { key: "Mod-f", run: openSearchPanel },
        ...searchKeymap,
        ...historyKeymap,
        ...defaultKeymap,
      ]),
    ];

    if (mode === "md") {
      exts.push(markdown());
    }

    return exts;
  }, [mode, readonly]);

  return (
    <div data-testid={testId}>
      <CodeMirror
        value={value}
        height="420px"
        extensions={extensions}
        onChange={(val) => onChange(val)}
      />
    </div>
  );
}
