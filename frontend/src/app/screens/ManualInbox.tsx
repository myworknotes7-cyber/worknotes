import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { getSummary } from "../api/boxes";
import { http } from "../api/http";

type NoteItem = {
  id: number;
  type: string;
  text_preview: string;
  url: string | null;
  created_at: string;
  is_pinned: boolean;
  status: string;
  tags: string[];
  suggested_tag: string | null;
  suggested_domain: string | null;
};

type NotesListResponse = {
  items: NoteItem[];
  total: number;
  page: number;
  page_size: number;
};

const QUICK_TAGS = ["#doc", "#work", "#video", "#audio", "#photo", "#linkfile"] as const;

export default function ManualInbox({ token }: { token: string }) {
  const [items, setItems] = useState<NoteItem[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<any>(null);

  const title = useMemo(() => `Разобрать вручную (inbox: ${total})`, [total]);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await http<NotesListResponse>(
        `/api/notes?box=inbox&page=1&page_size=50`,
        {},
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
  }, []);

  async function onTag(noteId: number, tag: string) {
    setBusyId(noteId);
    setError(null);

    // оптимистично: inbox = заметки без тегов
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

      const s = await getSummary(token);
      setSummary(s);
    } catch (e: any) {
      // откат
      setItems(prevItems);
      setTotal(prevItems.length);
      setError(e?.message ?? "Failed to tag note");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div style={{ padding: 16, maxWidth: 1000, margin: "0 auto" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <h2 style={{ margin: 0 }}>{title}</h2>
        <div style={{ display: "flex", gap: 12 }}>
          <button onClick={() => void load()} disabled={loading}>
            Обновить
          </button>
          <Link to="/">Назад</Link>
        </div>
      </div>

      {summary && (
        <div style={{ marginTop: 12, padding: 12, border: "1px solid rgba(255,255,255,0.12)", borderRadius: 8 }}>
          <div style={{ fontSize: 12, opacity: 0.8 }}>Сводка</div>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 6 }}>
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
          </div>
        </div>
      )}

      {error && (
        <div style={{ marginTop: 12, padding: 12, border: "1px solid rgba(255,0,0,0.35)", borderRadius: 8 }}>
          {error}
        </div>
      )}

      {loading ? (
        <div style={{ marginTop: 16 }}>Загрузка…</div>
      ) : (
        <div style={{ marginTop: 16, display: "grid", gap: 10 }}>
          {items.length === 0 ? (
            <div style={{ opacity: 0.8 }}>Inbox пуст (нет заметок без тегов).</div>
          ) : (
            items.map((n) => (
              <div
                key={n.id}
                style={{
                  padding: 12,
                  border: "1px solid rgba(255,255,255,0.12)",
                  borderRadius: 10,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 12, opacity: 0.8 }}>
                      #{n.id} • {n.type} • {new Date(n.created_at).toLocaleString()}
                      {n.is_pinned ? " • pinned" : ""}
                    </div>
                    <div style={{ marginTop: 6, whiteSpace: "pre-wrap" }}>{n.text_preview}</div>
                    {n.url && (
                      <div style={{ marginTop: 6, fontSize: 12, opacity: 0.9 }}>
                        <a href={n.url} target="_blank" rel="noreferrer">
                          {n.url}
                        </a>
                      </div>
                    )}
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: 8, minWidth: 220 }}>
                    <div style={{ fontSize: 12, opacity: 0.8 }}>Быстрый тег</div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                      {QUICK_TAGS.map((t) => (
                        <button
                          key={t}
                          onClick={() => void onTag(n.id, t)}
                          disabled={busyId === n.id}
                          style={{ cursor: busyId === n.id ? "not-allowed" : "pointer" }}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
