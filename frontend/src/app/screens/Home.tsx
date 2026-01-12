import { useEffect, useRef, useState } from "react";
import AppShell from "../components/AppShell";
import PrimaryButton from "../components/PrimaryButton";
import { inboxAutoSort, undoAutoSort } from "../api/inbox";
import { getSummary, BoxesSummary } from "../api/boxes";
import { pinnedDomains, PinnedDomainFolder } from "../api/domains";
import { useNavigate } from "react-router-dom";
import ToastUndo from "../components/ToastUndo";

function Tile(props: { title: string; count: number; hint: string; onClick: () => void; testId?: string }) {
  return (
    <button className="tile" data-testid={props.testId} onClick={props.onClick} style={{ textAlign: "left" }}>
      <div className="tileTitle">{props.title}</div>
      <div className="tileCount">{props.count}</div>
      <div className="tileHint">{props.hint}</div>
    </button>
  );
}

const LAST_AUTOSORT_RUN_KEY = "lastAutoSortRunId";

function formatAutoSortMessage(
  appliedTotal: number,
  stats?: { video?: number; audio?: number; photo?: number; document?: number; linkfile?: number } | null
) {
  const total = Number.isFinite(appliedTotal) ? appliedTotal : 0;
  const base = `Применено к ${total} заметкам.`;
  if (!stats) return base;

  const pairs: Array<[string, number | undefined]> = [
    ["#video", stats.video],
    ["#audio", stats.audio],
    ["#photo", stats.photo],
    ["#doc", stats.document],
    ["#linkfile", stats.linkfile],
  ];
  const parts = pairs
    .map(([label, raw]) => [label, Number(raw ?? 0)] as const)
    .filter(([, count]) => count > 0)
    .map(([label, count]) => `+${label}: ${count}`);
  if (parts.length === 0) return base;
  return `${base} ${parts.join(", ")}`;
}

export default function Home(props: { token: string }) {
  const nav = useNavigate();
  const [sum, setSum] = useState<BoxesSummary | null>(null);
  const [domains, setDomains] = useState<PinnedDomainFolder[]>([]);
  const [busy, setBusy] = useState(false);
  const [lastAutoMsg, setLastAutoMsg] = useState<string>("");
  const [toastOpen, setToastOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState("");
  const [undoBusy, setUndoBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [lastRunId, setLastRunId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(LAST_AUTOSORT_RUN_KEY);
    } catch {
      return null;
    }
  });

  
  const [globalQ, setGlobalQ] = useState<string>("");
async function refresh() {
    const [s, d] = await Promise.all([getSummary(props.token), pinnedDomains(props.token)]);
    setSum(s);
    setDomains(d);
  }

  useEffect(() => { refresh(); }, [props.token]);

  useEffect(() => {
    if (!menuOpen) return;
    const handler = (event: MouseEvent) => {
      if (!menuRef.current) return;
      if (menuRef.current.contains(event.target as Node)) return;
      setMenuOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [menuOpen]);

  async function runAuto() {
    if (busy) return;
    setBusy(true);
    setMenuOpen(false);
    try {
      const res = await inboxAutoSort(props.token);
      const appliedTotalRaw = res.applied_count ?? res.total ?? 0;
      const appliedTotal = Number.isFinite(Number(appliedTotalRaw)) ? Number(appliedTotalRaw) : 0;
      const message = formatAutoSortMessage(appliedTotal, res);
      setToastMsg(message);
      setToastOpen(true);
      setLastAutoMsg(message);

      const runId = res.run_id ?? null;
      try {
        if (runId) localStorage.setItem(LAST_AUTOSORT_RUN_KEY, runId);
        else localStorage.removeItem(LAST_AUTOSORT_RUN_KEY);
      } catch {
        // ignore storage issues
      }
      setLastRunId(runId);

      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function onUndoAutoSort() {
    if (undoBusy) return;
    const runId = lastRunId;
    if (!runId) return;
    setUndoBusy(true);
    try {
      await undoAutoSort(props.token, runId);
      try {
        localStorage.removeItem(LAST_AUTOSORT_RUN_KEY);
      } catch {
        // ignore storage issues
      }
      setLastRunId(null);
      setToastMsg("Откат выполнен.");
      setToastOpen(true);
      await refresh();
    } finally {
      setUndoBusy(false);
    }
  }

  function goAutoSortDetails() {
    const runId = lastRunId;
    if (runId) {
      nav(`/auto-sort?run_id=${encodeURIComponent(runId)}`);
    } else {
      nav("/auto-sort");
    }
    setToastOpen(false);
  }

  function goAutoSortPreview() {
    setMenuOpen(false);
    nav("/auto-sort");
  }

  function goAutoSortHistory() {
    const qs = new URLSearchParams();
    qs.set("section", "history");
    if (lastRunId) qs.set("run_id", lastRunId);
    setMenuOpen(false);
    nav(`/auto-sort?${qs.toString()}`);
  }

  function goSearch() {
    const q = globalQ.trim();
    const qs = new URLSearchParams();
    if (q) qs.set("q", q);
    qs.set("status", "all");
    nav(`/box/all?${qs.toString()}`);
  }

  return (
    <AppShell title="WorkNotes" right={<button className="btn" onClick={() => nav("/settings")}>⚙</button>}>
      <div className="col">
        <div className="row" style={{ gap: 10 }}>
          <input
            className="input"
            id="global-search-input"
            name="global-search"
            placeholder="Поиск по всем заметкам…"
            value={globalQ}
            onChange={(e) => setGlobalQ(e.target.value)}
            aria-label="Global search"
            onKeyDown={(e) => {
              if (e.key === "Enter") goSearch();
            }}
          />
          <button className="btn" onClick={goSearch} disabled={!globalQ.trim()}>
            Найти
          </button>
        </div>

        <div className="grid">
          <Tile title="Инбокс" count={sum?.inbox ?? 0} hint="Без тегов" onClick={() => nav("/box/inbox")} testId="tile-inbox" />
          <Tile title="Видео" count={sum?.video ?? 0} hint="#video" onClick={() => nav("/box/video")} testId="tile-video" />
          <Tile title="Аудио" count={sum?.audio ?? 0} hint="#audio" onClick={() => nav("/box/audio")} testId="tile-audio" />
          <Tile title="Фото" count={sum?.photo ?? 0} hint="#photo" onClick={() => nav("/box/photo")} testId="tile-photo" />
          <Tile title="Документы" count={sum?.doc ?? 0} hint="#doc" onClick={() => nav("/box/doc")} testId="tile-doc" />
          <Tile title="LinkFiles" count={sum?.linkfile ?? 0} hint="#linkfile" onClick={() => nav("/box/linkfile")} testId="tile-linkfile" />
        </div>

        <div className="splitBtn" ref={menuRef}>
          <button
            className="btn splitBtnMain"
            data-testid="autosort-run"
            onClick={runAuto}
            disabled={busy}
            type="button"
          >
            {busy ? "Разбираю…" : "Авторазобрать сейчас"}
          </button>
          <button
            className="btn splitBtnCaret"
            onClick={() => setMenuOpen((v) => !v)}
            disabled={busy}
            type="button"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-label="Открыть меню авторазбора"
          >
            ▼
          </button>
          {menuOpen ? (
            <div className="splitMenu" role="menu">
              <button className="splitMenuItem" role="menuitem" onClick={goAutoSortPreview} type="button">
                Предпросмотр
              </button>
              <button className="splitMenuItem" role="menuitem" onClick={goAutoSortHistory} type="button">
                История / Undo last run
              </button>
            </div>
          ) : null}
        </div>
        {lastAutoMsg ? <div className="small">{lastAutoMsg}</div> : null}

{domains.length ? (
  <div className="card" style={{ padding: 14 }}>
    <div style={{ fontWeight: 800 }}>Доменные папки</div>
    <div className="small" style={{ marginTop: 6 }}>Закреплённые правила доменов. Открытие — это фильтр по тегу.</div>
    <div className="col" style={{ marginTop: 10 }}>
      {domains.slice(0, 8).map(d => (
        <button key={d.id} className="btn" onClick={() => nav(`/box/tag/${encodeURIComponent(d.tag_name)}`)} style={{ textAlign: "left" }}>
          <b>{d.domain}</b> · {d.tag_name} <span className="muted">({d.count})</span>
        </button>
      ))}
      <button className="btn" onClick={() => nav("/settings#domains")}>Управлять правилами доменов</button>
    </div>
  </div>
) : null}
        <PrimaryButton onClick={() => nav("/process")} disabled={(sum?.inbox ?? 0) === 0 || busy}>
          Разобрать вручную
        </PrimaryButton>

        <div className="row">
          <button className="btn" data-testid="tile-archived" style={{ flex: 1 }} onClick={() => nav("/box/archived")}>Архив ({sum?.archived ?? 0})</button>
          <button className="btn" data-testid="tile-deleted" style={{ flex: 1 }} onClick={() => nav("/box/deleted")}>Корзина ({sum?.deleted ?? 0})</button>
        </div>

        <div className="small">
          Инбокс = заметки без тегов. Авторазбор ставит системные теги и убирает заметки из инбокса.
        </div>
      </div>
      <ToastUndo
        open={toastOpen}
        message={toastMsg}
        onClose={() => setToastOpen(false)}
        onUndo={onUndoAutoSort}
        undoLabel="Undo"
        disableUndo={!lastRunId || undoBusy}
        secondaryLabel="Details"
        onSecondary={goAutoSortDetails}
      />
    </AppShell>
  );
}
