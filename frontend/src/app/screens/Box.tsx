import { useEffect, useMemo, useRef, useState } from "react";
import AppShell from "../components/AppShell";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { archiveNote, deleteNote, restoreNote, unarchiveNote, togglePin, listNotes, NoteItem } from "../api/notes";
import ToastUndo from "../components/ToastUndo";
import TagPickerSheet from "../components/TagPickerSheet";
import { recentTags, Tag } from "../api/tags";
import { bulkAddTag, bulkArchive } from "../api/bulk";
import { HttpError } from "../api/http";
import NotesSearchBar from "../components/NotesSearchBar";

const SEARCH_DEBOUNCE_MS = 400;
const TEXT_LOADING = "\u0417\u0430\u0433\u0440\u0443\u0437\u043a\u0430...";
const TEXT_REFRESH = "\u041e\u0431\u043d\u043e\u0432\u043b\u0435\u043d\u0438\u0435...";
const TEXT_EMPTY_TITLE = "\u041d\u0438\u0447\u0435\u0433\u043e \u043d\u0435 \u043d\u0430\u0439\u0434\u0435\u043d\u043e";
const TEXT_EMPTY_HINT = "\u041f\u043e\u043f\u0440\u043e\u0431\u0443\u0439\u0442\u0435 \u0438\u0437\u043c\u0435\u043d\u0438\u0442\u044c \u0437\u0430\u043f\u0440\u043e\u0441";
const TEXT_LOAD_MORE = "\u041f\u043e\u043a\u0430\u0437\u0430\u0442\u044c \u0435\u0449\u0451";
function titleFor(id: string) {
  const map: Record<string, string> = {
    inbox: "РРЅР±РѕРєСЃ",
    video: "Р’РёРґРµРѕ",
    audio: "РђСѓРґРёРѕ",
    photo: "Р¤РѕС‚Рѕ",
    doc: "Р”РѕРєСѓРјРµРЅС‚С‹",
    linkfile: "РЎСЃС‹Р»РєРё",
    archived: "РђСЂС…РёРІ",
    deleted: "РљРѕСЂР·РёРЅР°",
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
          {selectMode ? "[x]" : "[ ]"}
        </button>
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
    setCanRetry(false);
    try {
      const res = await listNotes(buildListParams(nextPage), props.token, signal);
      if (signal?.aborted || reqId !== requestSeq.current) return;
      setTotal(res.total);
      if (reset) setItems(res.items);
      else setItems((prev) => [...prev, ...res.items]);
    } catch (e: any) {
      if (signal?.aborted || e?.name === "AbortError" || reqId !== requestSeq.current) return;
      // keep existing 402 behavior for bulk actions / Pro gates
      if (e instanceof HttpError && e.status === 402) {
        nav(`/pro?reason=${encodeURIComponent(e.detail || e.message)}`);
        return;
      }
      if (e instanceof HttpError) {
        if (e.status >= 500) {
          setError("Search service is temporarily unavailable. Please try again.");
        } else {
          setError(e.message || "Failed to load the list.");
        }
      } else {
        setError("Network error. Please check your connection and retry.");
      }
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
      setToastMsg("Р’ Р°СЂС…РёРІ");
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
      setToastMsg("Р’РµСЂРЅСѓР»Рё РёР· Р°СЂС…РёРІР°");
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
      setToastMsg("РЈРґР°Р»РµРЅРѕ");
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
      setToastMsg("Р’РѕСЃСЃС‚Р°РЅРѕРІР»РµРЅРѕ");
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
      setToastMsg(`РўРµРі: ${res.updated}`);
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
      setToastMsg(`Р’ Р°СЂС…РёРІ: ${res.updated}`);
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
        <NotesSearchBar
          value={qInput}
          onChange={setQInput}
          busy={busy}
          placeholder="Search (FTS)вЂ¦"
        />

        <div className="small muted" style={{ minHeight: 18 }}>
          {listBusy ? (listMode === "more" ? TEXT_LOADING : items.length ? TEXT_REFRESH : TEXT_LOADING) : null}
        </div>

        {error ? (
          <div className="card" style={{ padding: 12, border: "1px solid rgba(255,0,0,0.35)" }}>
            <div>{error}</div>
            {canRetry ? (
              <button
                className="btn"
                style={{ marginTop: 10 }}
                onClick={async () => {
                  const controller = new AbortController();
                  await load(1, true, controller.signal);
                }}
                disabled={busy}
              >
                Retry
              </button>
            ) : null}
          </div>
        ) : null}

        {!listBusy && !error && items.length === 0 ? (
          <div className="card" style={{ padding: 12 }}>
            <div style={{ fontWeight: 700 }}>{TEXT_EMPTY_TITLE}</div>
            <div className="small muted" style={{ marginTop: 6 }}>
              {TEXT_EMPTY_HINT}
            </div>
          </div>
        ) : null}


        {selectMode && selectedCount > 0 ? (
          <div className="card" style={{ padding: 12 }}>
            <div className="row" style={{ alignItems: "center" }}>
              <div style={{ fontWeight: 800 }}>Р’С‹Р±СЂР°РЅРѕ: {selectedCount}</div>
              <button className="btn" style={{ marginLeft: "auto" }} onClick={() => setSelected({})} disabled={busy}>
                РЎРЅСЏС‚СЊ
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
                РўРµРі
              </button>
              <button className="btn" style={{ flex: 1 }} onClick={onBulkArchive} disabled={busy}>
                РђСЂС…РёРІ
              </button>
            </div>
            <div className="small muted" style={{ marginTop: 8 }}>
              Bulk-РґРµР№СЃС‚РІРёСЏ РґРѕСЃС‚СѓРїРЅС‹ РІ Pro.
            </div>
          </div>
        ) : null}

        <div data-testid="notes-results">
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
                      title={n.is_pinned ? "РћС‚РєСЂРµРїРёС‚СЊ" : "Р—Р°РєСЂРµРїРёС‚СЊ"}
                      onClick={() => actTogglePin(n)}
                      disabled={busy}
                    >
                      {n.is_pinned ? "рџ“Њ" : "рџ“Ќ"}
                    </button>
                  ) : null}

                  {boxId === "archived" ? (
                    <button className="btn" style={{ flex: 1 }} onClick={() => actUnarchive(n)} disabled={busy}>
                      Р’РµСЂРЅСѓС‚СЊ
                    </button>
                  ) : boxId === "deleted" ? (
                    <button className="btn" style={{ flex: 1 }} onClick={() => actRestore(n)} disabled={busy}>
                      Р’РѕСЃСЃС‚Р°РЅРѕРІРёС‚СЊ
                    </button>
                  ) : (
                    <button className="btn" style={{ flex: 1 }} onClick={() => actArchive(n)} disabled={busy}>
                      РђСЂС…РёРІ
                    </button>
                  )}

                  <button className="btn" style={{ flex: 1 }} onClick={() => actDelete(n)} disabled={busy}>
                    РЈРґР°Р»РёС‚СЊ
                  </button>
                </div>
              ) : null}
            </div>
          );
        })}
        </div>

        {items.length ? (
          <div>
            <button
              className="btn"
              data-testid="notes-load-more"
              onClick={async () => {
                if (busy) return;
                const next = page + 1;
                setPage(next);
                await load(next, false);
              }}
              disabled={busy || !canLoadMore}
              style={{ opacity: canLoadMore ? 1 : 0.5 }}
            >
              {TEXT_LOAD_MORE}
            </button>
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

