import { useEffect, useMemo, useState } from "react";
import AppShell from "../components/AppShell";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { archiveNote, deleteNote, restoreNote, unarchiveNote, togglePin, listNotes, NoteItem } from "../api/notes";
import ToastUndo from "../components/ToastUndo";
import TagPickerSheet from "../components/TagPickerSheet";
import { recentTags, Tag } from "../api/tags";
import { bulkAddTag, bulkArchive } from "../api/bulk";
import { HttpError } from "../api/http";
import NotesFiltersBar, { NotesFiltersDraft, parseCsv, normalizeCsv } from "../components/NotesFiltersBar";

function titleFor(id: string) {
  const map: Record<string, string> = {
        all: "Поиск",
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

function readDraftFromSearchParams(sp: URLSearchParams): NotesFiltersDraft {
  return {
    q: sp.get("q") ?? "",
    tags_csv: normalizeCsv(sp.get("tags") ?? ""),
    domains_csv: normalizeCsv(sp.get("domains") ?? ""),
    created_from: sp.get("created_from") ?? "",
    created_to: sp.get("created_to") ?? "",
    pinned: (sp.get("pinned") as any) ?? "",
  };
}

function writeDraftToSearchParams(sp: URLSearchParams, draft: NotesFiltersDraft) {
  const setOrDelete = (k: string, v: string) => {
    const vv = (v ?? "").trim();
    if (!vv) sp.delete(k);
    else sp.set(k, vv);
  };

  setOrDelete("q", draft.q);
  setOrDelete("tags", normalizeCsv(draft.tags_csv).replace(/,\s+/g, ","));
  setOrDelete("domains", normalizeCsv(draft.domains_csv).replace(/,\s+/g, ","));
  setOrDelete("created_from", draft.created_from);
  setOrDelete("created_to", draft.created_to);

  if (draft.pinned === "true" || draft.pinned === "false") sp.set("pinned", draft.pinned);
  else sp.delete("pinned");
}

export default function Box(props: { token: string }) {
  const { id } = useParams();
  const boxId = id ?? "inbox";
  const isGlobalSearch = boxId === "all";
  const nav = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // Keep `status` in query string in sync (DoD requires it).
// For global search box `/box/all` we keep `status` as a user-controlled scope switch:
// all|active|archived|deleted|inbox (default: all).
useEffect(() => {
  if (isGlobalSearch) {
    if (!searchParams.get("status")) {
      const sp = new URLSearchParams(searchParams);
      sp.set("status", "all");
      setSearchParams(sp, { replace: true });
    }
    return;
  }

  if (!isStatusBox(boxId)) {
    if (searchParams.has("status")) {
      const sp = new URLSearchParams(searchParams);
      sp.delete("status");
      setSearchParams(sp, { replace: true });
    }
    return;
  }

  // status boxes force `status=<boxId>`
  if (searchParams.get("status") !== boxId) {
    const sp = new URLSearchParams(searchParams);
    sp.set("status", boxId);
    setSearchParams(sp, { replace: true });
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [boxId]);


  const [items, setItems] = useState<NoteItem[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // pagination: page-based (backend supports page/page_size)
  const PAGE_SIZE = 20;
  const [page, setPage] = useState<number>(1);

  // filters draft (UI) synced with URL
  const [draft, setDraft] = useState<NotesFiltersDraft>(() => readDraftFromSearchParams(searchParams));
  useEffect(() => {
    setDraft(readDraftFromSearchParams(searchParams));
  }, [searchParams]);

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

  const right = (
    <div className="row" style={{ gap: 8 }}>
      {bulkAvailable ? (
        <button
          className="btn"
          onClick={async () => {
            const next = !selectMode;
            setSelectMode(next);
            if (!next) setSelected({});
          }}
          disabled={busy}
          title="Bulk"
          style={{ width: 44 }}
        >
          {selectMode ? "✓" : "☑"}
        </button>
      ) : null}
    </div>
  );

  const filtersKey = useMemo(() => {
    // only parameters that affect backend listing
    return [
      boxId,
      searchParams.get("q") ?? "",
      searchParams.get("tags") ?? "",
      searchParams.get("domains") ?? "",
      searchParams.get("created_from") ?? "",
      searchParams.get("created_to") ?? "",
      searchParams.get("pinned") ?? "",
      searchParams.get("status") ?? "",
    ].join("|");
  }, [boxId, searchParams]);

  function buildListParams(nextPage: number) {
    const q = (searchParams.get("q") ?? "").trim();
    const tags = parseCsv(searchParams.get("tags") ?? "");
    const domains = parseCsv(searchParams.get("domains") ?? "");
    const created_from = searchParams.get("created_from") ?? undefined;
    const created_to = searchParams.get("created_to") ?? undefined;
    const pinnedRaw = searchParams.get("pinned");
    const pinned = pinnedRaw === "true" ? true : pinnedRaw === "false" ? false : undefined;

    let status: any = isStatusBox(boxId) ? boxId : undefined;
let box: string | undefined = isStatusBox(boxId) ? undefined : boxId;

if (isGlobalSearch) {
  const raw = (searchParams.get("status") ?? "all").trim().toLowerCase();
  const allowed = new Set(["all", "active", "archived", "deleted", "inbox"]);
  status = allowed.has(raw) ? raw : "all";
  box = undefined;
}

    return {
      status,
      box,
      q: q || undefined,
      tags: tags.length ? tags : undefined,
      domains: domains.length ? domains : undefined,
      created_from: created_from || undefined,
      created_to: created_to || undefined,
      pinned,
      page: nextPage,
      page_size: PAGE_SIZE,
    } as const;
  }

  async function load(nextPage: number, reset: boolean) {
    setBusy(true);
    setError(null);
    try {
      const res = await listNotes(buildListParams(nextPage), props.token);
      setTotal(res.total);
      if (reset) setItems(res.items);
      else setItems((prev) => [...prev, ...res.items]);
    } catch (e: any) {
      // keep existing 402 behavior for bulk actions / Pro gates
      if (e instanceof HttpError && e.status === 402) {
        nav(`/pro?reason=${encodeURIComponent(e.detail || e.message)}`);
        return;
      }
      setError(e?.message ?? "Ошибка загрузки списка");
    } finally {
      setBusy(false);
    }
  }

  // reload when filters or box change
  useEffect(() => {
    resetSelection();
    setPage(1);
    void load(1, true);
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
    setTagOpen(false);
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

  function applyDraft() {
    const sp = new URLSearchParams(searchParams);
    writeDraftToSearchParams(sp, draft);
    // keep status in query
    if (isStatusBox(boxId)) sp.set("status", boxId);
    setSearchParams(sp, { replace: true });
  }

  function resetFilters() {
    const sp = new URLSearchParams(searchParams);
    sp.delete("q");
    sp.delete("tags");
    sp.delete("domains");
    sp.delete("created_from");
    sp.delete("created_to");
    sp.delete("pinned");
    if (isStatusBox(boxId)) sp.set("status", boxId);
    setSearchParams(sp, { replace: true });
  }

  function changeStatus(next: "inbox" | "archived" | "deleted") {
    // preserve all current query filters
    const sp = new URLSearchParams(searchParams);
    sp.set("status", next);
    setSearchParams(sp, { replace: true });
    nav(`/box/${next}?${sp.toString()}`, { replace: true });
  }

  const canLoadMore = items.length < total;

  return (
    <AppShell title={titleFor(boxId)} right={right} back backFallback="/">
      <div className="col">
        {isGlobalSearch ? (
  <div className="row" style={{ gap: 8, flexWrap: "wrap", alignItems: "center" }}>
    <div className="small muted" style={{ marginRight: 4 }}>Статус:</div>
    {[
      ["all", "Все"],
      ["active", "Active"],
      ["inbox", "Inbox"],
      ["archived", "Архив"],
      ["deleted", "Корзина"],
    ].map(([k, label]) => {
      const cur = (searchParams.get("status") ?? "all").toLowerCase();
      const active = cur === k;
      return (
        <button
          key={k}
          className="btn"
          style={{
            padding: "6px 10px",
            opacity: active ? 1 : 0.7,
            borderColor: active ? "rgba(255,255,255,0.35)" : undefined,
          }}
          onClick={() => {
            const sp = new URLSearchParams(searchParams);
            sp.set("status", k);
            setSearchParams(sp, { replace: true });
            setPage(1);
            resetSelection();
          }}
        >
          {label}
        </button>
      );
    })}
  </div>
) : null}

{isGlobalSearch ? (

  <NotesFiltersBar

    value={draft}

    onChange={(next) => setDraft(next)}

    onApply={applyDraft}

    onReset={resetFilters}

    busy={busy}

  />

) : (

  <NotesFiltersBar

    value={draft}

    onChange={(next) => setDraft(next)}

    status={(isStatusBox(boxId) ? (boxId as "inbox" | "archived" | "deleted") : ((searchParams.get("status") as "inbox" | "archived" | "deleted" | null) || "inbox"))}

    onStatusChange={changeStatus}

    onApply={applyDraft}

    onReset={resetFilters}

    busy={busy}

  />

)}
        {error ? (
          <div className="card" style={{ padding: 12, border: "1px solid rgba(255,0,0,0.35)" }}>
            {error}
          </div>
        ) : null}


        {selectMode && selectedCount > 0 ? (
          <div className="card" style={{ padding: 12 }}>
            <div className="row" style={{ alignItems: "center" }}>
              <div style={{ fontWeight: 800 }}>Выбрано: {selectedCount}</div>
              <button className="btn" style={{ marginLeft: "auto" }} onClick={() => setSelected({})} disabled={busy}>
                Снять
              </button>
            </div>
            <div className="row" style={{ marginTop: 10 }}>
              <button
                className="btn"
                style={{ flex: 1 }}
                onClick={async () => {
                  await ensureRecentTags();
                  setTagOpen(true);
                }}
                disabled={busy}
              >
                Тег
              </button>
              <button className="btn" style={{ flex: 1 }} onClick={onBulkArchive} disabled={busy}>
                Архив
              </button>
            </div>
            <div className="small muted" style={{ marginTop: 8 }}>
              Bulk-действия доступны в Pro.
            </div>
          </div>
        ) : null}

        {viewItems.map((n) => {
          const checked = !!selected[n.id];
          const rowStyle: any = { alignItems: "center" };
          return (
            <div key={n.id} className="card" style={{ padding: 14 }}>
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
                <a href={n.url} target="_blank" rel="noreferrer" className="small muted" style={{ display: "block", marginTop: 8 }}>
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
                    <button className="btn" style={{ flex: 1 }} onClick={() => actUnarchive(n)} disabled={busy}>
                      Вернуть
                    </button>
                  ) : boxId === "deleted" ? (
                    <button className="btn" style={{ flex: 1 }} onClick={() => actRestore(n)} disabled={busy}>
                      Восстановить
                    </button>
                  ) : (
                    <button className="btn" style={{ flex: 1 }} onClick={() => actArchive(n)} disabled={busy}>
                      Архив
                    </button>
                  )}

                  <button className="btn" style={{ flex: 1 }} onClick={() => actDelete(n)} disabled={busy}>
                    Удалить
                  </button>
                </div>
              ) : null}
            </div>
          );
        })}

        <button
          className="btn"
          onClick={async () => {
            if (busy) return;
            const next = page + 1;
            setPage(next);
            await load(next, false);
          }}
          disabled={busy || !canLoadMore}
          style={{ opacity: canLoadMore ? 1 : 0.5 }}
        >
          Загрузить ещё ({items.length}/{total})
        </button>

        <TagPickerSheet
          open={tagOpen}
          token={props.token}
          recent={tags}
          onClose={() => setTagOpen(false)}
          onPick={(tag) => { void onPickBulkTag(tag); }}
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