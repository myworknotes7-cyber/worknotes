import { useMemo, useRef } from "react";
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

function wrapWithMarker(view: EditorView, marker: string) {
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
  view.dispatch({ changes: change, selection: nextSel, scrollIntoView: true });
  view.focus();
}

function insertLinePrefix(view: EditorView, prefix: string) {
  const sel = view.state.selection.main;
  const line = view.state.doc.lineAt(sel.from);
  view.dispatch({
    changes: { from: line.from, to: line.from, insert: prefix },
    selection: EditorSelection.range(sel.from + prefix.length, sel.to + prefix.length),
    scrollIntoView: true,
  });
  view.focus();
}

export default function ObsidianEditor({
  mode,
  value,
  onChange,
  readonly = false,
  testId = "doc-editor",
}: ObsidianEditorProps) {
  const viewRef = useRef<EditorView | null>(null);
  const extensions = useMemo(() => {
    const exts = [
      workNotesTheme,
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
      exts.push(workNotesHighlight);
      exts.push(markdown());
    }

    return exts;
  }, [mode, readonly]);

  return (
    <div data-testid={testId} data-mode={mode}>
      {!readonly ? (
        <div
          className="row mb-2"
          style={{
            gap: 8,
            flexWrap: "wrap",
            padding: "8px 10px",
            borderRadius: "12px",
            border: "1px solid rgba(255,255,255,0.08)",
            background:
              "linear-gradient(180deg, rgba(255,255,255,0.04) 0%, rgba(255,255,255,0.01) 100%)",
            boxShadow: "0 8px 18px rgba(0,0,0,0.25)",
          }}
          data-testid="editor-toolbar"
        >
          <button
            type="button"
            className="btnSecondary h-8 px-3"
            data-testid="toolbar-bold"
            onClick={() => viewRef.current && wrapWithMarker(viewRef.current, "**")}
          >
            B
          </button>
          <button
            type="button"
            className="btnSecondary h-8 px-3"
            data-testid="toolbar-italic"
            onClick={() => viewRef.current && wrapWithMarker(viewRef.current, "_")}
          >
            I
          </button>
          <button
            type="button"
            className="btnSecondary h-8 px-3"
            data-testid="toolbar-strike"
            onClick={() => viewRef.current && wrapWithMarker(viewRef.current, "~~")}
          >
            S
          </button>
          <button
            type="button"
            className="btnSecondary h-8 px-3"
            data-testid="toolbar-code"
            onClick={() => viewRef.current && wrapWithMarker(viewRef.current, "`")}
          >
            &lt;/&gt;
          </button>
          <button
            type="button"
            className="btnSecondary h-8 px-3"
            data-testid="toolbar-checkbox"
            onClick={() => viewRef.current && insertLinePrefix(viewRef.current, "- [ ] ")}
          >
            [ ]
          </button>
          <button
            type="button"
            className="btnSecondary h-8 px-3"
            data-testid="toolbar-h1"
            onClick={() => viewRef.current && insertLinePrefix(viewRef.current, "# ")}
          >
            H1
          </button>
          <button
            type="button"
            className="btnSecondary h-8 px-3"
            data-testid="toolbar-h2"
            onClick={() => viewRef.current && insertLinePrefix(viewRef.current, "## ")}
          >
            H2
          </button>
          <button
            type="button"
            className="btnSecondary h-8 px-3"
            data-testid="toolbar-quote"
            onClick={() => viewRef.current && insertLinePrefix(viewRef.current, "> ")}
          >
            &gt;
          </button>
        </div>
      ) : null}
      <CodeMirror
        value={value}
        height="520px"
        extensions={extensions}
        onChange={(val) => onChange(val)}
        onCreateEditor={(view) => {
          viewRef.current = view;
        }}
        onUpdate={(update) => {
          viewRef.current = update.view;
        }}
        basicSetup={{ lineNumbers: false }}
      />
    </div>
  );
}
