import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { getSummary, refreshSummary } from "../api/boxes";
import { http } from "../api/http";
import NotesFiltersBar, { NotesFiltersDraft, parseCsv, normalizeCsv } from "../components/NotesFiltersBar";
import { listNotes, NoteItem } from "../api/notes";
import AppShell from "../components/AppShell";
import { Button, Card } from "../../ui/primitives";

type NotesListResponse = {
  items: NoteItem[];
  total: number;
  page: number;
  page_size: number;
};

const QUICK_TAGS = ["#doc", "#work", "#video", "#audio", "#photo", "#linkfile"] as const;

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

export default function ManualInbox({ token }: { token: string }) {
  const nav = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [items, setItems] = useState<NoteItem[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<any>(null);

  const [draft, setDraft] = useState<NotesFiltersDraft>(() => readDraftFromSearchParams(searchParams));
  useEffect(() => {
    setDraft(readDraftFromSearchParams(searchParams));
  }, [searchParams]);

  const title = useMemo(() => `Разобрать вручную (inbox: ${total})`, [total]);

  const filtersKey = useMemo(() => {
    return [
      searchParams.get("q") ?? "",
      searchParams.get("tags") ?? "",
      searchParams.get("domains") ?? "",
      searchParams.get("created_from") ?? "",
      searchParams.get("created_to") ?? "",
      searchParams.get("pinned") ?? "",
    ].join("|");
  }, [searchParams]);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const q = (searchParams.get("q") ?? "").trim();
      const tags = parseCsv(searchParams.get("tags") ?? "");
      const domains = parseCsv(searchParams.get("domains") ?? "");
      const created_from = searchParams.get("created_from") ?? undefined;
      const created_to = searchParams.get("created_to") ?? undefined;
      const pinnedRaw = searchParams.get("pinned");
      const pinned = pinnedRaw === "true" ? true : pinnedRaw === "false" ? false : undefined;

      const res: NotesListResponse = await listNotes(
        {
          status: "inbox",
          q: q || undefined,
          tags: tags.length ? tags : undefined,
          domains: domains.length ? domains : undefined,
          created_from: created_from || undefined,
          created_to: created_to || undefined,
          pinned,
          page: 1,
          page_size: 50,
        },
        token
      );

      setItems(res.items);
      setTotal(res.total);

      const s = await getSummary(token);
      setSummary(s);
    } catch (e: any) {
      setError(e?.message ?? "Failed to load inbox");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtersKey]);

  function applyDraft() {
    const sp = new URLSearchParams(searchParams);
    writeDraftToSearchParams(sp, draft);
    // status is fixed on this screen, but keep it in URL as part of DoD
    sp.set("status", "inbox");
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
    sp.set("status", "inbox");
    setSearchParams(sp, { replace: true });
  }

  async function onTag(noteId: number, tag: string) {
    setBusyId(noteId);
    setError(null);

    // optimistic: inbox = notes without tags
    const prevItems = items;
    setItems((x) => x.filter((n) => n.id !== noteId));
    setTotal((t) => Math.max(0, t - 1));

    try {
      await http<NoteItem>(
        `/api/notes/${noteId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tags: [tag] }),
        },
        token
      );

      const s = await refreshSummary(token);
      setSummary(s);

      // reload list with current filters
      await load();
    } catch (e: any) {
      // rollback
      setItems(prevItems);
      setTotal(prevItems.length);
      setError(e?.message ?? "Failed to tag note");
    } finally {
      setBusyId(null);
    }
  }

  const right = (
    <div className="row" style={{ gap: 8 }}>
      <Button variant="secondary" onClick={() => void load()} disabled={loading}>
        Обновить
      </Button>
      <Button
        variant="ghost"
        onClick={() => nav("/")}
        aria-label="Close"
        className="h-9 w-10 justify-center px-0"
        style={{ border: "none", boxShadow: "none" }}
      >
        ✕
      </Button>
    </div>
  );

  return (
    <AppShell title={title} right={right} back backFallback="/">
      <div className="col">
        <NotesFiltersBar
          value={draft}
          onChange={setDraft}
          onApply={applyDraft}
          onReset={resetFilters}
          busy={loading || busyId !== null}
        />

        {summary ? (
          <Card style={{ padding: 12 }}>
            <div className="small muted">Сводка</div>
            <div className="row" style={{ gap: 12, flexWrap: "wrap", marginTop: 6 }}>
              <span>
                inbox: <b>{summary.inbox}</b>
              </span>
              <span>
                doc: <b>{summary.doc}</b>
              </span>
              <span>
                video: <b>{summary.video}</b>
              </span>
              <span>
                audio: <b>{summary.audio}</b>
              </span>
              <span>
                photo: <b>{summary.photo}</b>
              </span>
              <span>
                linkfile: <b>{summary.linkfile}</b>
              </span>
              <span>
                archived: <b>{summary.archived}</b>
              </span>
              <span>
                deleted: <b>{summary.deleted}</b>
              </span>
            </div>
          </Card>
        ) : null}

        {error ? (
          <Card style={{ padding: 12, borderColor: "rgba(255,0,0,0.35)" }}>
            {error}
          </Card>
        ) : null}

        {loading ? (
          <div style={{ marginTop: 6 }}>Загрузка…</div>
        ) : (
          <div className="col" style={{ marginTop: 6 }}>
            {items.length === 0 ? (
              <div className="muted small">Inbox пуст (нет заметок без тегов или фильтры не совпали).</div>
            ) : (
              items.map((n) => (
                <Card key={n.id} style={{ padding: 12 }}>
                  <div className="row" style={{ justifyContent: "space-between", gap: 12 }}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="small muted">
                        #{n.id} • {n.type} • {new Date(n.created_at).toLocaleString()}
                        {n.is_pinned ? " • pinned" : ""}
                      </div>
                      <div style={{ marginTop: 6, whiteSpace: "pre-wrap" }}>{n.text_preview}</div>
                      {n.url ? (
                        <a href={n.url} target="_blank" rel="noreferrer" className="small" style={{ opacity: 0.85 }}>
                          {n.url}
                        </a>
                      ) : null}
                    </div>

                    <div style={{ display: "grid", gap: 8, alignContent: "start" }}>
                      <div className="small muted">Предложения</div>
                      <div className="chips" style={{ justifyContent: "flex-end" }}>
                        {n.suggested_tag ? (
                          <button
                            className="chip"
                            disabled={busyId === n.id}
                            onClick={() => void onTag(n.id, n.suggested_tag!)}
                          >
                            {n.suggested_tag}
                          </button>
                        ) : null}
                        {n.suggested_domain ? (
                          <button className="chip" disabled title="domain suggestion (read-only)" style={{ opacity: 0.7 }}>
                            {n.suggested_domain}
                          </button>
                        ) : null}
                      </div>

                      <div className="small muted" style={{ marginTop: 4 }}>
                        Быстрые теги
                      </div>
                      <div className="chips" style={{ justifyContent: "flex-end" }}>
                        {QUICK_TAGS.map((t) => (
                          <button
                            key={t}
                            className="chip"
                            disabled={busyId === n.id}
                            onClick={() => void onTag(n.id, t)}
                          >
                            {t}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </Card>
              ))
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
