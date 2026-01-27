import { useEffect, useMemo, useRef, useState } from "react";
import AppShell from "../components/AppShell";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { MapPin, Pin } from "lucide-react";
import { archiveNote, deleteNote, restoreNote, unarchiveNote, togglePin, listNotes, NoteItem } from "../api/notes";
import ToastUndo from "../components/ToastUndo";
import TagPickerSheet from "../components/TagPickerSheet";
import { recentTags, Tag } from "../api/tags";
import { bulkAddTag, bulkArchive } from "../api/bulk";
import { HttpError } from "../api/http";
import NotesSearchBar from "../components/NotesSearchBar";

import { Button, Card } from "../../ui/primitives";
import { EmptyState, ErrorState, LoadingCard } from "../../ui/feedback";

const SEARCH_DEBOUNCE_MS = 400;
const TEXT_LOADING = "Загрузка...";
const TEXT_REFRESH = "Обновление...";
const TEXT_EMPTY_TITLE = "Ничего не найдено";
const TEXT_EMPTY_HINT = "Попробуйте изменить запрос";
const TEXT_LOAD_MORE = "Показать ещё";

const SYSTEM_TAGS = new Set(["#video", "#audio", "#photo", "#doc", "#linkfile"]);

function normalizeTagName(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  return trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
}

function isSystemTag(tag: string): boolean {
  return SYSTEM_TAGS.has(normalizeTagName(tag).toLowerCase());
}

function titleFor(id: string) {
  const map: Record<string, string> = {
    inbox: "Инбокс",
    video: "Видео",
    audio: "Аудио",
    photo: "Фото",
    doc: "Документы",
    linkfile: "Ссылки",
    archived: "Архив",
    deleted: "Корзина",
  };
  return map[id] ?? id;
}

function isStatusBox(id: string) {
  return id === "inbox" || id === "archived" || id === "deleted";
}

export default function Box(props: { token: string }) {
  const { id } = useParams();
  const boxId = id ?? "inbox";
  const nav = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // Live search input state (kept in sync with URL `?q=`).
  const qFromUrl = searchParams.get("q") ?? "";
  const [qInput, setQInput] = useState<string>(qFromUrl);

  // Sync input when URL changes (back/forward navigation, manual edits).
  useEffect(() => {
    setQInput(qFromUrl);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qFromUrl]);

  // Immediate write to URL (source of truth for loading).
  useEffect(() => {
    const sp = new URLSearchParams(searchParams);
    const next = (qInput ?? "").trim();

    if (next) sp.set("q", next);
    else sp.delete("q");

    // Remove legacy filters from this screen (FTS-only UI).
    sp.delete("tags");
    sp.delete("domains");
    sp.delete("created_from");
    sp.delete("created_to");
    sp.delete("pinned");

    // Do not touch `status` here; it is managed separately.
    if (sp.toString() !== searchParams.toString()) {
      setSearchParams(sp, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qInput, searchParams]);

  // Keep `status` in query string in sync (DoD requires it).
  useEffect(() => {
    if (!isStatusBox(boxId)) {
      if (searchParams.has("status")) {
        const sp = new URLSearchParams(searchParams);
        sp.delete("status");
        setSearchParams(sp, { replace: true });
      }
      return;
    }
    const qStatus = searchParams.get("status");
    if (qStatus !== boxId) {
      const sp = new URLSearchParams(searchParams);
      sp.set("status", boxId);
      setSearchParams(sp, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boxId]);

  const [items, setItems] = useState<NoteItem[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [busy, setBusy] = useState<boolean>(false);
  const [listBusy, setListBusy] = useState<boolean>(false);
  const [listMode, setListMode] = useState<"reset" | "more" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorTitle, setErrorTitle] = useState<string>("Ошибка");
  const [errorActionLabel, setErrorActionLabel] = useState<string | null>(null);
  const [errorActionTestId, setErrorActionTestId] = useState<string | undefined>(undefined);
  const [errorAction, setErrorAction] = useState<(() => void) | null>(null);
  const [canRetry, setCanRetry] = useState(false);

  // pagination: page-based (backend supports page/page_size)
  const PAGE_SIZE = 20;
  const [page, setPage] = useState<number>(1);

  const requestSeq = useRef(0);

  const [toastOpen, setToastOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState("");
  const [undoAction, setUndoAction] = useState<null | (() => Promise<void>)>(null);

  // bulk mode
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Record<number, true>>({});
  const selectedIds = useMemo(
    () =>
      Object.keys(selected)
        .map((x) => parseInt(x, 10))
        .filter((n) => Number.isFinite(n)),
    [selected]
  );
  const selectedCount = selectedIds.length;

  const bulkAvailable = boxId !== "archived" && boxId !== "deleted"; // MVP: bulk on active boxes only

  function resetSelection() {
    setSelected({});
    setSelectMode(false);
  }

  // pinned-first stable view (do not mutate original order inside groups)
  const viewItems = useMemo(() => {
    return items
      .map((n, idx) => ({ n, idx }))
      .sort((a, b) => {
        const p = Number(!!b.n.is_pinned) - Number(!!a.n.is_pinned);
        return p !== 0 ? p : a.idx - b.idx;
      })
      .map((x) => x.n);
  }, [items]);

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

  const right = (
    <div className="row" style={{ gap: 8 }}>
      {bulkAvailable ? (
        <Button
          variant={selectMode ? "primary" : "secondary"}
          onClick={() => {
            const next = !selectMode;
            setSelectMode(next);
            if (!next) setSelected({});
          }}
          disabled={busy}
          aria-label={selectMode ? "Готово" : "Выбрать"}
        >
          {selectMode ? "Готово" : "Выбрать"}
        </Button>
      ) : null}
    </div>
  );

  const filtersKey = useMemo(() => {
    // Only parameters that affect backend listing (FTS-only).
    return [boxId, searchParams.get("q") ?? "", searchParams.get("status") ?? ""].join("|");
  }, [boxId, searchParams]);

  function buildListParams(nextPage: number) {
    const q = (searchParams.get("q") ?? "").trim();

    const status: any = isStatusBox(boxId) ? boxId : undefined;
    const box: string | undefined = isStatusBox(boxId) ? undefined : boxId;

    return {
      status,
      box,
      q: q || undefined,
      page: nextPage,
      page_size: PAGE_SIZE,
    } as const;
  }

  async function load(nextPage: number, reset: boolean, signal?: AbortSignal) {
    const reqId = ++requestSeq.current;
    setBusy(true);
    setListBusy(true);
    setListMode(reset ? "reset" : "more");
    setError(null);
    setErrorTitle("Ошибка");
    setErrorActionLabel(null);
    setErrorActionTestId(undefined);
    setErrorAction(null);
    setCanRetry(false);
    try {
      const res = await listNotes(buildListParams(nextPage), props.token, signal);
      if (signal?.aborted || reqId !== requestSeq.current) return;
      setTotal(res.total);
      if (reset) setItems(res.items);
      else setItems((prev) => [...prev, ...res.items]);
    } catch (e: any) {
      if (signal?.aborted || reqId !== requestSeq.current) return;
      // keep existing 402 behavior for bulk actions / Pro gates
      if (e instanceof HttpError && e.status === 402) {
        nav(`/pro?reason=${encodeURIComponent(e.detail || e.message)}`);
        return;
      }
      if (e instanceof HttpError) {
        if (e.status === 401) {
          setErrorTitle("Требуется авторизация");
          setError("Требуется авторизация");
          setErrorActionLabel("Перейти в настройки");
          setErrorActionTestId("go-settings");
          setErrorAction(() => () => nav("/settings"));
          setCanRetry(false);
          return;
        }
        if (e.status >= 500) {
          setErrorTitle("Ошибка сервера");
          setError("Сервис поиска временно недоступен. Попробуйте ещё раз.");
        } else {
          setErrorTitle("Ошибка загрузки");
          setError(e.message || "Не удалось загрузить список.");
        }
      } else {
        setErrorTitle("Ошибка сети");
        setError("Ошибка сети. Проверьте соединение и попробуйте ещё раз.");
      }
      setErrorActionLabel("Повторить");
      setErrorActionTestId("error-retry");
      setErrorAction(() => () => {
        const controller = new AbortController();
        void load(1, true, controller.signal);
      });
      setCanRetry(true);
    } finally {
      if (reqId === requestSeq.current) {
        setBusy(false);
        setListBusy(false);
        setListMode(null);
      }
    }
  }

  // reload when filters or box change
  useEffect(() => {
    resetSelection();
    setPage(1);
    const controller = new AbortController();
    const t = window.setTimeout(() => {
      void load(1, true, controller.signal);
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      window.clearTimeout(t);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtersKey]);

  async function actTogglePin(n: NoteItem) {
    setBusy(true);
    try {
      await togglePin(props.token, n.id);
      await load(1, true);
    } finally {
      setBusy(false);
    }
  }

  async function actArchive(n: NoteItem) {
    setBusy(true);
    try {
      await archiveNote(props.token, n.id);
      setToastMsg("В архив");
      setUndoAction(() => async () => {
        await unarchiveNote(props.token, n.id);
        await load(1, true);
      });
      setToastOpen(true);
      await load(1, true);
    } finally {
      setBusy(false);
    }
  }

  async function actUnarchive(n: NoteItem) {
    setBusy(true);
    try {
      await unarchiveNote(props.token, n.id);
      setToastMsg("Вернули из архива");
      setUndoAction(() => async () => {
        await archiveNote(props.token, n.id);
        await load(1, true);
      });
      setToastOpen(true);
      await load(1, true);
    } finally {
      setBusy(false);
    }
  }

  async function actDelete(n: NoteItem) {
    setBusy(true);
    try {
      await deleteNote(props.token, n.id);
      setToastMsg("Удалено");
      setUndoAction(() => async () => {
        await restoreNote(props.token, n.id);
        await load(1, true);
      });
      setToastOpen(true);
      await load(1, true);
    } finally {
      setBusy(false);
    }
  }

  async function actRestore(n: NoteItem) {
    setBusy(true);
    try {
      await restoreNote(props.token, n.id);
      setToastMsg("Восстановлено");
      setUndoAction(() => async () => {
        await deleteNote(props.token, n.id);
        await load(1, true);
      });
      setToastOpen(true);
      await load(1, true);
    } finally {
      setBusy(false);
    }
  }

  const [tagOpen, setTagOpen] = useState(false);
  const [tags, setTags] = useState<Tag[]>([]);

  async function ensureRecentTags() {
    if (tags.length) return;
    setTags(await recentTags(props.token, 10));
  }

  async function onPickBulkTag(tag: string) {
    if (!selectedIds.length) return;
    setTagOpen(false);
    if (isSystemTag(tag)) {
      setToastMsg("Content type views cannot be assigned manually.");
      setToastOpen(true);
      return;
    }
    setBusy(true);
    try {
      const res = await bulkAddTag(props.token, selectedIds, tag);
      setToastMsg(`Тег: ${res.updated}`);
      setUndoAction(null);
      setToastOpen(true);
      resetSelection();
      await load(1, true);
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
      setUndoAction(null);
      setToastOpen(true);
      resetSelection();
      await load(1, true);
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

  const canLoadMore = items.length < total;

  return (
    <AppShell title={titleFor(boxId)} right={right} back backFallback="/">
      <div className="col">
      <NotesSearchBar value={qInput} onChange={setQInput} busy={busy} placeholder="Поиск (FTS)…" />

        <div className="small muted" style={{ minHeight: 18 }}>
          {listBusy ? (listMode === "more" ? TEXT_LOADING : items.length ? TEXT_REFRESH : TEXT_LOADING) : null}
        {listBusy && !error && items.length === 0 ? <LoadingCard message="Загрузка списка..." /> : null}
        </div>

        {error ? (
          <ErrorState
            title={errorTitle}
            message={error}
            actionLabel={errorActionLabel ?? undefined}
            actionTestId={errorActionTestId}
            onAction={errorAction ?? undefined}
            disabled={busy}
          />
        ) : null}

        {!listBusy && !error && items.length === 0 ? (
          <EmptyState title={TEXT_EMPTY_TITLE} hint={TEXT_EMPTY_HINT} />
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
              <Button style={{ flex: 1 }} onClick={onBulkArchive} disabled={busy}>
                Архив
              </Button>
            </div>
            <div className="small muted" style={{ marginTop: 8 }}>
              Массовые действия доступны в Pro.
            </div>
          </Card>
        ) : null}

        <div data-testid="notes-results">
          {viewItems.map((n) => {
            const checked = !!selected[n.id];
            const rowStyle: any = { alignItems: "center" };
            return (
              <Card key={n.id} style={{ padding: 14 }}>
                <div className="row" style={rowStyle}>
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
                    {new Date(n.created_at).toLocaleString()}
                  </div>
                  <div style={{ marginLeft: "auto" }} className="small muted">
                    {n.status}
                  </div>
                </div>

                <div style={{ marginTop: 8, whiteSpace: "pre-wrap" }}>{n.text_preview}</div>

                {n.url ? (
                  <a
                    href={n.url}
                    target="_blank"
                    rel="noreferrer"
                    className="small muted"
                    style={{ display: "block", marginTop: 8 }}
                  >
                    {n.url}
                  </a>
                ) : null}

                <div className="chips" style={{ marginTop: 10 }}>
                  {n.tags?.map((t) => (
                    <span key={t} className="chip">
                      {t}
                    </span>
                  ))}
                </div>

                {!selectMode ? (
                  <div className="row" style={{ marginTop: 10 }}>
                    {boxId !== "archived" && boxId !== "deleted" ? (
                      <Button
                        variant="ghost"
                        style={{ width: 44 }}
                        title={n.is_pinned ? "Открепить" : "Закрепить"}
                        onClick={() => actTogglePin(n)}
                        disabled={busy}
                        aria-label={n.is_pinned ? "Unpin" : "Pin"}
                      >
                        {n.is_pinned ? <Pin size={18} strokeWidth={1.5} className="text-current" /> : <MapPin size={18} strokeWidth={1.5} className="text-current" />}
                      </Button>
                    ) : null}

                    {boxId === "archived" ? (
                      <Button style={{ flex: 1 }} onClick={() => actUnarchive(n)} disabled={busy}>
                        Вернуть
                      </Button>
                    ) : boxId === "deleted" ? (
                      <Button style={{ flex: 1 }} onClick={() => actRestore(n)} disabled={busy}>
                        Восстановить
                      </Button>
                    ) : (
                      <Button style={{ flex: 1 }} onClick={() => actArchive(n)} disabled={busy}>
                        Архив
                      </Button>
                    )}

                    <Button style={{ flex: 1 }} onClick={() => actDelete(n)} disabled={busy}>
                      Удалить
                    </Button>
                  </div>
                ) : null}
              </Card>
            );
          })}
        </div>

        {items.length ? (
          <div>
            <Button
              data-testid="notes-load-more"
              onClick={async () => {
                if (busy) return;
                const next = page + 1;
                setPage(next);
                await load(next, false);
              }}
              disabled={busy || !canLoadMore}
              style={{ opacity: canLoadMore ? 1 : 0.5, width: "100%" }}
            >
              {TEXT_LOAD_MORE}
            </Button>
            <div className="small muted" style={{ minHeight: 18, marginTop: 6 }}>
              {listBusy && listMode === "more" ? TEXT_LOADING : null}
            </div>
          </div>
        ) : null}

        <TagPickerSheet
          open={tagOpen}
          token={props.token}
          recent={tags}
          onClose={() => setTagOpen(false)}
          onPick={(tag) => {
            void onPickBulkTag(tag);
          }}
        />

        <ToastUndo
          open={toastOpen}
          message={toastMsg}
          onUndo={async () => {
            if (undoAction) await undoAction();
            setToastOpen(false);
          }}
          onClose={() => setToastOpen(false)}
        />
      </div>
    </AppShell>
  );
}
