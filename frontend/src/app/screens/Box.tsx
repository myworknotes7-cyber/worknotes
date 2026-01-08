import { useEffect, useMemo, useState } from "react";
import AppShell from "../components/AppShell";
import { listBox } from "../api/boxes";
import { Note } from "../api/inbox";
import { useNavigate, useParams } from "react-router-dom";
import { archiveNote, deleteNote, restoreNote, unarchiveNote, togglePin } from "../api/notes";
import ToastUndo from "../components/ToastUndo";
import TagPickerSheet from "../components/TagPickerSheet";
import { recentTags, Tag } from "../api/tags";
import { bulkAddTag, bulkArchive } from "../api/bulk";
import { HttpError } from "../api/http";

function titleFor(id: string) {
  const map: Record<string, string> = {
    inbox: "Инбокс",
    video: "Видео",
    audio: "Аудио",
    photo: "Фото",
    doc: "Документы",
    linkfile: "LinkFiles",
    archived: "Архив",
    deleted: "Корзина"
  };
  return map[id] || "Список";
}

export default function BoxScreen(props: { token: string }) {
  const nav = useNavigate();
  const { id } = useParams();
  const boxId = id || "inbox";

  const [items, setItems] = useState<Note[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [busy, setBusy] = useState(false);

  const [toastOpen, setToastOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState("");
  const [undoAction, setUndoAction] = useState<null | (() => Promise<void>)>(null);

  // bulk mode
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Record<number, true>>({});
  const selectedIds = useMemo(() => Object.keys(selected).map(x => parseInt(x, 10)).filter(n => Number.isFinite(n)), [selected]);
  const selectedCount = selectedIds.length;
// pinned-first stable view (do not mutate original order inside groups)
const viewItems = useMemo(() => {
  return items
    .map((n, idx) => ({ n, idx }))
    .sort((a, b) => {
      const p = Number(!!b.n.is_pinned) - Number(!!a.n.is_pinned);
      return p !== 0 ? p : a.idx - b.idx;
    })
    .map(x => x.n);
}, [items]);


  const [tagOpen, setTagOpen] = useState(false);
  const [tags, setTags] = useState<Tag[]>([]);

  const bulkAvailable = boxId !== "archived" && boxId !== "deleted"; // MVP: bulk on active boxes only

  function resetSelection() {
    setSelected({});
    setSelectMode(false);
  }

  async function load(reset = false) {
    setBusy(true);
    try {
      const res = await listBox(props.token, boxId, 20, reset ? 0 : offset);
      setTotal(res.total);
      if (reset) {
        setItems(res.items);
        setOffset(res.items.length);
      } else {
        setItems(prev => [...prev, ...res.items]);
        setOffset(offset + res.items.length);
      }
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    setItems([]); setTotal(0); setOffset(0);
    resetSelection();
    load(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boxId, props.token]);

  async function actArchive(n: Note) {
    await archiveNote(props.token, n.id);
    setToastMsg("Отправлено в архив");
    setUndoAction(() => async () => { await unarchiveNote(props.token, n.id); await load(true); });
    setToastOpen(true);
    await load(true);
  }
async function actTogglePin(n: Note) {
  setBusy(true);
  try {
    const res = await togglePin(props.token, n.id);
    setItems(prev => prev.map(x => (x.id === n.id ? { ...x, is_pinned: res.is_pinned } : x)));
  } finally {
    setBusy(false);
  }
}


  async function actUnarchive(n: Note) {
    await unarchiveNote(props.token, n.id);
    setToastMsg("Возвращено из архива");
    setUndoAction(() => async () => { await archiveNote(props.token, n.id); await load(true); });
    setToastOpen(true);
    await load(true);
  }

  async function actDelete(n: Note) {
    await deleteNote(props.token, n.id);
    setToastMsg("Удалено (в корзину)");
    setUndoAction(() => async () => { await restoreNote(props.token, n.id); await load(true); });
    setToastOpen(true);
    await load(true);
  }

  async function actRestore(n: Note) {
    await restoreNote(props.token, n.id);
    setToastMsg("Восстановлено");
    setUndoAction(() => async () => { await deleteNote(props.token, n.id); await load(true); });
    setToastOpen(true);
    await load(true);
  }

  async function ensureRecentTags() {
    if (tags.length) return;
    setTags(await recentTags(props.token, 10));
  }

  async function onPickBulkTag(tagName: string) {
    setBusy(true);
    try {
      const res = await bulkAddTag(props.token, selectedIds, tagName);
      setToastMsg(`Тег ${tagName} добавлен: ${res.updated}`);
      setUndoAction(null);
      setToastOpen(true);
      setTagOpen(false);
      resetSelection();
      await load(true);
      setTags(await recentTags(props.token, 10));
    } catch (e: any) {
      if (e instanceof HttpError && e.status === 402) {
        nav(`/pro?reason=${encodeURIComponent(e.detail || e.message)}`);
        return;
      }
      throw e;
    } finally {
      setBusy(false);
    }
  }

  async function onBulkArchive() {
    setBusy(true);
    try {
      const res = await bulkArchive(props.token, selectedIds);
      setToastMsg(`В архив: ${res.updated}`);
      setUndoAction(null);
      setToastOpen(true);
      resetSelection();
      await load(true);
    } catch (e: any) {
      if (e instanceof HttpError && e.status === 402) {
        nav(`/pro?reason=${encodeURIComponent(e.detail || e.message)}`);
        return;
      }
      throw e;
    } finally {
      setBusy(false);
    }
  }

  const right = (
    <div className="row" style={{ gap: 8 }}>
      {bulkAvailable ? (
        <button className="btn" onClick={async () => {
          const next = !selectMode;
          setSelectMode(next);
          setSelected({});
          if (next) await ensureRecentTags();
        }} disabled={busy}>
          {selectMode ? "Готово" : "Выбрать"}
        </button>
      ) : null}
      <button className="btn" onClick={() => nav("/")}>✕</button>
    </div>
  );

  return (
    <AppShell title={titleFor(boxId)} right={right} back backFallback="/">
      <div className="col">
        {selectMode && selectedCount > 0 ? (
          <div className="card" style={{ padding: 12 }}>
            <div className="row" style={{ alignItems: "center" }}>
              <div style={{ fontWeight: 800 }}>Выбрано: {selectedCount}</div>
              <button className="btn" style={{ marginLeft: "auto" }} onClick={() => setSelected({})} disabled={busy}>Снять</button>
            </div>
            <div className="row" style={{ marginTop: 10 }}>
              <button className="btn" style={{ flex: 1 }} onClick={async () => { await ensureRecentTags(); setTagOpen(true); }} disabled={busy}>Тег</button>
              <button className="btn" style={{ flex: 1 }} onClick={onBulkArchive} disabled={busy}>Архив</button>
            </div>
            <div className="small muted" style={{ marginTop: 8 }}>Bulk-действия доступны в Pro.</div>
          </div>
        ) : null}

        {viewItems.map(n => {
          const checked = !!selected[n.id];
          return (
            <div key={n.id} className="card" style={{ padding: 14 }}>
              <div className="row" style={{ alignItems: "center" }}>
                {selectMode ? (
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => setSelected(prev => {
                      const copy = { ...prev };
                      if (copy[n.id]) delete copy[n.id]; else copy[n.id] = true;
                      return copy;
                    })}
                  />
                ) : null}
                <div className="small" style={{ marginLeft: selectMode ? 10 : 0 }}>
                  {n.type.toUpperCase()} · {new Date(n.created_at).toLocaleString()}{n.is_pinned ? " · 📌" : ""}
                </div>
              </div>

              <div style={{ marginTop: 8, fontWeight: 700 }}>{n.text_preview || "(без текста)"}</div>
              {n.tags?.length ? <div className="small" style={{ marginTop: 8 }}>Теги: {n.tags.join(" ")}</div> : null}

              {!selectMode ? (
                <div className="row" style={{ marginTop: 10 }}>
{boxId !== "archived" && boxId !== "deleted" ? (
  <button
    className="btn"
    style={{ width: 44 }}
    title={n.is_pinned ? "Открепить" : "Закрепить"}
    onClick={() => actTogglePin(n)}
    disabled={busy}
  >
    {n.is_pinned ? "📌" : "📍"}
  </button>
) : null}

                  {boxId === "archived" ? (
                    <button className="btn" style={{ flex: 1 }} onClick={() => actUnarchive(n)} disabled={busy}>Вернуть</button>
                  ) : boxId === "deleted" ? (
                    <button className="btn" style={{ flex: 1 }} onClick={() => actRestore(n)} disabled={busy}>Восстановить</button>
                  ) : (
                    <button className="btn" style={{ flex: 1 }} onClick={() => actArchive(n)} disabled={busy}>Архив</button>
                  )}
                  <button className="btn" style={{ flex: 1 }} onClick={() => actDelete(n)} disabled={busy}>Удалить</button>
                </div>
              ) : null}
            </div>
          );
        })}

        <button className="btn" onClick={() => load(false)} disabled={busy || offset >= total} style={{ opacity: offset < total ? 1 : 0.5 }}>
          Загрузить ещё ({offset}/{total})
        </button>
      </div>

      <TagPickerSheet open={tagOpen} token={props.token} recent={tags} onClose={() => setTagOpen(false)} onPick={onPickBulkTag} />

      <ToastUndo
        open={toastOpen}
        message={toastMsg}
        onUndo={async () => {
          if (undoAction) await undoAction();
          setToastOpen(false);
        }}
        onClose={() => setToastOpen(false)}
      />
    </AppShell>
  );
}
