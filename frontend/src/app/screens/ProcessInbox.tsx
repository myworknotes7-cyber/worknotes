import { useEffect, useState } from "react";
import AppShell from "../components/AppShell";
import ProgressPill from "../components/ProgressPill";
import NoteCardFocus from "../components/NoteCardFocus";
import ActionBar from "../components/ActionBar";
import TagPickerSheet from "../components/TagPickerSheet";
import ConfirmSheet from "../components/ConfirmSheet";
import ToastUndo from "../components/ToastUndo";
import { inboxNext, Note } from "../api/inbox";
import { recentTags, addTag, removeTag, Tag } from "../api/tags";
import { togglePin, archiveNote, unarchiveNote, deleteNote, restoreNote } from "../api/notes";
import { useNavigate } from "react-router-dom";
import { Button, Card } from "../../ui/primitives";

type Undo =
  | { kind: "tag"; noteId: number; tagName: string }
  | { kind: "archive"; noteId: number }
  | { kind: "delete"; noteId: number };

export default function ProcessInbox(props: { token: string }) {
  const nav = useNavigate();
  const [note, setNote] = useState<Note | null>(null);
  const [remaining, setRemaining] = useState(0);
  const [excludeIds, setExcludeIds] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);

  const [tags, setTags] = useState<Tag[]>([]);
  const [tagOpen, setTagOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [undo, setUndo] = useState<Undo | null>(null);
  const [toastOpen, setToastOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState("");

  async function loadNext(localExclude?: number[]) {
    const ex = localExclude ?? excludeIds;
    const res = await inboxNext(props.token, ex);
    setNote(res.note);
    setRemaining(res.remaining_count);
  }

  useEffect(() => {
    (async () => {
      const [t] = await Promise.all([recentTags(props.token, 10), loadNext([])]);
      setTags(t);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.token]);

  async function onPickTag(tagName: string) {
    if (!note) return;
    setBusy(true);
    try {
      await addTag(props.token, note.id, tagName);
      setUndo({ kind: "tag", noteId: note.id, tagName });
      setToastMsg(`Тег ${tagName} добавлен`);
      setToastOpen(true);

      setTagOpen(false);
      await loadNext(excludeIds);
      setTags(await recentTags(props.token, 10));
    } finally {
      setBusy(false);
    }
  }

  async function onPin() {
    if (!note) return;
    setBusy(true);
    try {
      const res = await togglePin(props.token, note.id);
      setNote({ ...note, is_pinned: res.is_pinned });
    } finally {
      setBusy(false);
    }
  }

  async function onArchive() {
    if (!note) return;
    setBusy(true);
    try {
      await archiveNote(props.token, note.id);
      setUndo({ kind: "archive", noteId: note.id });
      setToastMsg("Отправлено в архив");
      setToastOpen(true);

      await loadNext(excludeIds);
    } finally {
      setBusy(false);
    }
  }

  async function onDelete() {
    if (!note) return;
    setBusy(true);
    try {
      await deleteNote(props.token, note.id);
      setUndo({ kind: "delete", noteId: note.id });
      setToastMsg("Удалено (в корзину)");
      setToastOpen(true);

      setConfirmDelete(false);
      await loadNext(excludeIds);
    } finally {
      setBusy(false);
    }
  }

  async function onNext() {
    if (!note) return;
    const nextExclude = [...excludeIds, note.id].slice(-50);
    setExcludeIds(nextExclude);
    await loadNext(nextExclude);
  }

  async function doUndo() {
    if (!undo) return;
    setBusy(true);
    try {
      if (undo.kind === "tag") {
        await removeTag(props.token, undo.noteId, undo.tagName);
        await loadNext(excludeIds);
      } else if (undo.kind === "archive") {
        await unarchiveNote(props.token, undo.noteId);
        await loadNext(excludeIds);
      } else if (undo.kind === "delete") {
        await restoreNote(props.token, undo.noteId);
        await loadNext(excludeIds);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell
      title="Разобрать вручную"
      right={
        <Button
          variant="ghost"
          onClick={() => nav("/")}
          aria-label="Close"
          className="h-9 w-10 justify-center px-0"
          style={{ border: "none", boxShadow: "none" }}
          disabled={busy}
        >
          ✕
        </Button>
      }
      back
      backFallback="/"
    >
      <div className="col">
        <ProgressPill remaining={remaining} />

        {!note ? (
          <Card style={{ padding: 14 }}>
            <div style={{ fontWeight: 800, fontSize: 18 }}>Инбокс пуст</div>
            <div className="small" style={{ marginTop: 8 }}>
              Все заметки получили теги или были убраны в архив.
            </div>
            <div style={{ marginTop: 12 }}>
              <Button variant="primary" style={{ width: "100%" }} onClick={() => nav("/")}>
                На главную
              </Button>
            </div>
          </Card>
        ) : (
          <>
            <NoteCardFocus note={note} />

            {note.suggested_tag ? (
              <Card style={{ padding: 12 }}>
                <div className="small">
                  Обнаружен домен: <b>{note.suggested_domain}</b>
                </div>
                <div style={{ marginTop: 6, fontWeight: 800 }}>Предложение: {note.suggested_tag}</div>
                <Button
                  variant="primary"
                  style={{ width: "100%", marginTop: 10 }}
                  disabled={busy}
                  onClick={() => onPickTag(note.suggested_tag!)}
                >
                  Применить тег
                </Button>
              </Card>
            ) : null}

            <Card style={{ padding: 12 }}>
              <div className="small" style={{ marginBottom: 8 }}>
                Быстрые теги
              </div>
              <div className="chips">
                {tags.slice(0, 8).map((t) => (
                  <button key={t.id} className="chip" disabled={busy} onClick={() => onPickTag(t.name)}>
                    {t.name}
                  </button>
                ))}
                <button className="chip" disabled={busy} onClick={() => setTagOpen(true)}>
                  +
                </button>
              </div>
            </Card>

            <ActionBar
              busy={busy}
              onTag={() => setTagOpen(true)}
              onPin={onPin}
              onArchive={onArchive}
              onDelete={() => setConfirmDelete(true)}
            />

            <Button variant="primary" onClick={onNext} disabled={busy}>
              Далее
            </Button>
          </>
        )}
      </div>

      <TagPickerSheet open={tagOpen} token={props.token} recent={tags} onClose={() => setTagOpen(false)} onPick={onPickTag} />

      <ConfirmSheet
        open={confirmDelete}
        title="Удалить заметку?"
        confirmText="Удалить"
        onCancel={() => setConfirmDelete(false)}
        onConfirm={onDelete}
      />

      <ToastUndo
        open={toastOpen}
        message={toastMsg}
        onUndo={async () => {
          await doUndo();
          setToastOpen(false);
        }}
        disableUndo={busy}
        onClose={() => setToastOpen(false)}
      />
    </AppShell>
  );
}
