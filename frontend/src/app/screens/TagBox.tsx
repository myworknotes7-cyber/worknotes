import { useEffect, useMemo, useState } from "react";
import AppShell from "../components/AppShell";
import { useNavigate, useParams } from "react-router-dom";
import { Note } from "../api/inbox";
import { http, HttpError } from "../api/http";
import ToastUndo from "../components/ToastUndo";
import { deleteNote, restoreNote, archiveNote, unarchiveNote } from "../api/notes";
import TagPickerSheet from "../components/TagPickerSheet";
import { recentTags, Tag } from "../api/tags";
import { bulkAddTag, bulkArchive } from "../api/bulk";
import { Button, Card } from "../../ui/primitives";
import { EmptyState, ErrorState, LoadingCard } from "../../ui/feedback";

type NotesPage = { items: Note[]; total: number; offset: number; limit: number };

export default function TagBox(props: { token: string }) {
  const nav = useNavigate();
  const { tag } = useParams();
  const tagName = decodeURIComponent(tag || "");

  const [items, setItems] = useState<Note[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [toastOpen, setToastOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState("");
  const [undo, setUndo] = useState<null | (() => Promise<void>)>(null);

  // bulk mode
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Record<number, true>>({});
  const selectedIds = useMemo(
    () => Object.keys(selected).map((x) => parseInt(x, 10)).filter((n) => Number.isFinite(n)),
    [selected]
  );
  const selectedCount = selectedIds.length;

  const [tagOpen, setTagOpen] = useState(false);
  const [tags, setTags] = useState<Tag[]>([]);

  function resetSelection() {
    setSelected({});
    setSelectMode(false);
  }

  async function load(reset = false) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const off = reset ? 0 : offset;
      const res = await http<NotesPage>(
        `/api/boxes/tag/${encodeURIComponent(tagName)}?limit=20&offset=${off}`,
        {},
        props.token
      );
      setTotal(res.total);
      if (reset) {
        setItems(res.items);
        setOffset(res.items.length);
      } else {
        setItems((prev) => [...prev, ...res.items]);
        setOffset((prev) => prev + res.items.length);
      }
    } catch (e: any) {
      if (e instanceof HttpError && e.status === 402) {
        nav(`/pro?reason=${encodeURIComponent(e.detail || e.message)}`);
        return;
      }
      setError(e?.message || "Не удалось загрузить список.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    setItems([]);
    setTotal(0);
    setOffset(0);
    resetSelection();
    load(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tagName, props.token]);

  useEffect(() => {
    if (!selectMode || !items.length) return;
    const ids = new Set(items.map((item) => item.id));
    setSelected((prev) => {
      const next: Record<number, true> = {};
      for (const key of Object.keys(prev)) {
        const id = parseInt(key, 10);
        if (Number.isFinite(id) && ids.has(id)) next[id] = true;
      }
      return Object.keys(next).length === Object.keys(prev).length ? prev : next;
    });
  }, [items, selectMode]);

  async function actDelete(n: Note) {
    setBusy(true);
    try {
      await deleteNote(props.token, n.id);
      setToastMsg("Удалено (в корзину)");
      setUndo(() => async () => {
        await restoreNote(props.token, n.id);
        await load(true);
      });
      setToastOpen(true);
      await load(true);
    } finally {
      setBusy(false);
    }
  }

  async function actArchive(n: Note) {
    setBusy(true);
    try {
      await archiveNote(props.token, n.id);
      setToastMsg("Отправлено в архив");
      setUndo(() => async () => {
        await unarchiveNote(props.token, n.id);
        await load(true);
      });
      setToastOpen(true);
      await load(true);
    } finally {
      setBusy(false);
    }
  }

  async function ensureRecentTags() {
    if (tags.length) return;
    setTags(await recentTags(props.token, 10));
  }

  async function onPickBulkTag(tagNamePick: string) {
    if (!selectedIds.length) return;
    setBusy(true);
    try {
      const res = await bulkAddTag(props.token, selectedIds, tagNamePick);
      setToastMsg(`Тег ${tagNamePick} добавлен: ${res.updated}`);
      setUndo(null);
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
    if (!selectedIds.length) return;
    setBusy(true);
    try {
      const res = await bulkArchive(props.token, selectedIds);
      setToastMsg(`В архив: ${res.updated}`);
      setUndo(null);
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
      <Button
        variant={selectMode ? "primary" : "secondary"}
        onClick={async () => {
          const next = !selectMode;
          setSelectMode(next);
          setSelected({});
          if (next) await ensureRecentTags();
        }}
        disabled={busy}
      >
        {selectMode ? "Готово" : "Выбрать"}
      </Button>
    </div>
  );

  return (
    <AppShell title={tagName} right={right} back backFallback="/">
      <div className="col">
        {busy && items.length === 0 ? <LoadingCard message="Загрузка списка..." /> : null}
        {error ? (
          <ErrorState
            title="Ошибка загрузки"
            message={error}
            actionLabel="Повторить"
            onAction={() => void load(items.length === 0)}
            disabled={busy}
          />
        ) : null}
        {!busy && !error && items.length === 0 ? (
          <EmptyState title="Ничего не найдено" hint="В этом теге пока нет заметок." />
        ) : null}

        {selectMode && selectedCount > 0 ? (
          <Card style={{ padding: 12 }}>
            <div className="row" style={{ alignItems: "center" }}>
              <div style={{ fontWeight: 800 }}>Выбрано: {selectedCount}</div>
              <Button variant="ghost" style={{ marginLeft: "auto" }} onClick={() => setSelected({})} disabled={busy}>
                Снять
              </Button>
            </div>

            <div className="row" style={{ marginTop: 10 }}>
              <Button
                style={{ flex: 1 }}
                onClick={async () => {
                  await ensureRecentTags();
                  setTagOpen(true);
                }}
                disabled={busy}
              >
                Тег
              </Button>
              <Button variant="secondary" style={{ flex: 1 }} onClick={onBulkArchive} disabled={busy}>
                Архив
              </Button>
            </div>
            <div className="small muted" style={{ marginTop: 8 }}>
              Bulk-действия доступны в Pro.
            </div>
          </Card>
        ) : null}

        {items.map((n) => {
          const checked = !!selected[n.id];
          return (
            <Card key={n.id} style={{ padding: 14 }}>
              <div className="row" style={{ alignItems: "center" }}>
                {selectMode ? (
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      setSelected((prev) => {
                        const copy = { ...prev };
                        if (copy[n.id]) delete copy[n.id];
                        else copy[n.id] = true;
                        return copy;
                      })
                    }
                  />
                ) : null}
                <div className="small" style={{ marginLeft: selectMode ? 10 : 0 }}>
                  {n.type.toUpperCase()} · {new Date(n.created_at).toLocaleString()}
                </div>
              </div>

              <div style={{ marginTop: 8, fontWeight: 800 }}>{n.text_preview || "(без текста)"}</div>
              {n.tags?.length ? (
                <div className="small" style={{ marginTop: 8 }}>
                  Теги: {n.tags.join(" ")}
                </div>
              ) : null}

              {!selectMode ? (
                <div className="row" style={{ marginTop: 10 }}>
                  <Button variant="secondary" style={{ flex: 1 }} onClick={() => actArchive(n)} disabled={busy}>
                    Архив
                  </Button>
                  <Button style={{ flex: 1 }} onClick={() => actDelete(n)} disabled={busy}>
                    Удалить
                  </Button>
                </div>
              ) : null}
            </Card>
          );
        })}

        <Button
          onClick={() => load(false)}
          disabled={busy || offset >= total}
          style={{ opacity: offset < total ? 1 : 0.5 }}
        >
          Загрузить ещё ({offset}/{total})
        </Button>
      </div>

      <TagPickerSheet open={tagOpen} token={props.token} recent={tags} onClose={() => setTagOpen(false)} onPick={onPickBulkTag} />

      <ToastUndo
        open={toastOpen}
        message={toastMsg}
        onUndo={async () => {
          if (!undo || busy) return;
          setBusy(true);
          try {
            await undo();
            setToastOpen(false);
          } finally {
            setBusy(false);
          }
        }}
        disableUndo={busy}
        onClose={() => setToastOpen(false)}
      />
    </AppShell>
  );
}
