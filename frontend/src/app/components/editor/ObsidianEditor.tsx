import { useMemo, useRef } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { markdown } from "@codemirror/lang-markdown";
import { EditorSelection, EditorState } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { openSearchPanel, search, searchKeymap } from "@codemirror/search";
import { Button } from "../../../ui/primitives";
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
          className="row mb-2 flex-wrap gap-2 rounded-xl border border-white/10 bg-[linear-gradient(180deg,rgba(255,255,255,0.04)_0%,rgba(255,255,255,0.01)_100%)] py-2 px-2.5 shadow-[0_8px_18px_rgba(0,0,0,0.25)]"
          data-testid="editor-toolbar"
        >
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="h-8 px-3"
            data-testid="toolbar-bold"
            onClick={() => viewRef.current && wrapWithMarker(viewRef.current, "**")}
          >
            B
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="h-8 px-3"
            data-testid="toolbar-italic"
            onClick={() => viewRef.current && wrapWithMarker(viewRef.current, "_")}
          >
            I
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="h-8 px-3"
            data-testid="toolbar-strike"
            onClick={() => viewRef.current && wrapWithMarker(viewRef.current, "~~")}
          >
            S
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="h-8 px-3"
            data-testid="toolbar-code"
            onClick={() => viewRef.current && wrapWithMarker(viewRef.current, "`")}
          >
            &lt;/&gt;
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="h-8 px-3"
            data-testid="toolbar-checkbox"
            onClick={() => viewRef.current && insertLinePrefix(viewRef.current, "- [ ] ")}
          >
            [ ]
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="h-8 px-3"
            data-testid="toolbar-h1"
            onClick={() => viewRef.current && insertLinePrefix(viewRef.current, "# ")}
          >
            H1
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="h-8 px-3"
            data-testid="toolbar-h2"
            onClick={() => viewRef.current && insertLinePrefix(viewRef.current, "## ")}
          >
            H2
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="h-8 px-3"
            data-testid="toolbar-quote"
            onClick={() => viewRef.current && insertLinePrefix(viewRef.current, "> ")}
          >
            &gt;
          </Button>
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
