import { useEffect, useRef, useState } from "react";
import AppShell from "../components/AppShell";
import PrimaryButton from "../components/PrimaryButton";
import { inboxAutoSort, undoAutoSort } from "../api/inbox";
import { getSummary, BoxesSummary } from "../api/boxes";
import { pinnedDomains, PinnedDomainFolder } from "../api/domains";
import { useNavigate } from "react-router-dom";
import ToastUndo from "../components/ToastUndo";

import { Button, Card, Input } from "../../ui/primitives";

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
  const [domainsExpanded, setDomainsExpanded] = useState(false);

  async function refresh() {
    const [s, d] = await Promise.all([getSummary(props.token), pinnedDomains(props.token)]);
    setSum(s);
    setDomains(d);
  }

  useEffect(() => {
    refresh();
  }, [props.token]);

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

  const DOMAINS_COLLAPSED_COUNT = 2;
  const visibleDomains = domainsExpanded ? domains : domains.slice(0, DOMAINS_COLLAPSED_COUNT);
  const hiddenCount = Math.max(0, domains.length - DOMAINS_COLLAPSED_COUNT);

  return (
    <AppShell
      title="WorkNotes"
      right={
        <Button
          variant="ghost"
          aria-label="Settings"
          onClick={() => nav("/settings")}
          className="h-9 w-10 justify-center px-0"
          data-testid="settings-open"
        >
          ⚙
        </Button>
      }
    >
      <div className="col">
        {/* Global search */}
        <div className="row" style={{ gap: 10 }}>
          <Input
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
          <Button onClick={goSearch} disabled={!globalQ.trim()}>
            Найти
          </Button>
        </div>

        {/* Main tiles (kept as-is to avoid changing layout CSS) */}
        <div className="grid">
          <Tile title="Инбокс" count={sum?.inbox ?? 0} hint="Без тегов" onClick={() => nav("/box/inbox")} testId="tile-inbox" />
          <Tile title="Видео" count={sum?.video ?? 0} hint="#video" onClick={() => nav("/box/video")} testId="tile-video" />
          <Tile title="Аудио" count={sum?.audio ?? 0} hint="#audio" onClick={() => nav("/box/audio")} testId="tile-audio" />
          <Tile title="Фото" count={sum?.photo ?? 0} hint="#photo" onClick={() => nav("/box/photo")} testId="tile-photo" />
          <Tile title="Документы" count={sum?.doc ?? 0} hint="#doc" onClick={() => nav("/box/doc")} testId="tile-doc" />
          <Tile title="LinkFiles" count={sum?.linkfile ?? 0} hint="#linkfile" onClick={() => nav("/box/linkfile")} testId="tile-linkfile" />
        </div>

        {/* Auto-sort split button */}
        <div className="splitBtn" ref={menuRef}>
          <Button className="splitBtnMain" data-testid="autosort-run" onClick={runAuto} disabled={busy} type="button">
            {busy ? "Разбираю…" : "Авторазобрать сейчас"}
          </Button>
          <Button
            className="splitBtnCaret"
            variant="ghost"
            onClick={() => setMenuOpen((v) => !v)}
            disabled={busy}
            type="button"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-label="Открыть меню авторазбора"
          >
            ▼
          </Button>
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

        {/* Domain folders (compact + expandable with internal scroll) */}
        {domains.length ? (
          <Card className="p-4">
            <div className="row" style={{ alignItems: "center", justifyContent: "space-between", gap: 10 }}>
              <div style={{ fontWeight: 800 }}>Доменные папки</div>
              <Button
                variant="ghost"
                aria-label="Настройки доменных правил"
                className="h-9 w-10 justify-center px-0"
                onClick={() => nav("/settings#domains")}
              >
                ⚙
              </Button>
            </div>

            <div className="small" style={{ marginTop: 6 }}>
              Закреплённые правила доменов. Открытие — это фильтр по тегу.
            </div>

            <div
              className="col"
              style={{
                marginTop: 10,
                maxHeight: domainsExpanded ? 320 : undefined,
                overflowY: domainsExpanded ? "auto" : "visible",
                paddingRight: domainsExpanded ? 2 : 0,
              }}
            >
              {visibleDomains.map((d) => (
                <Button
                  key={d.id}
                  variant="secondary"
                  onClick={() => nav(`/box/tag/${encodeURIComponent(d.tag_name)}`)}
                  style={{ textAlign: "left", justifyContent: "flex-start" }}
                >
                  <b>{d.domain}</b> · {d.tag_name} <span className="muted">({d.count})</span>
                </Button>
              ))}
            </div>

            {hiddenCount > 0 ? (
              <div style={{ marginTop: 10 }}>
                <Button
                  variant="ghost"
                  onClick={() => setDomainsExpanded((v) => !v)}
                  style={{ justifyContent: "flex-start" }}
                >
                  {domainsExpanded ? "Свернуть ▴" : `Показать ещё ${hiddenCount} ▾`}
                </Button>
              </div>
            ) : null}
          </Card>
        ) : null}

        {/* Manual processing CTA (stays right under domains section) */}
        <PrimaryButton onClick={() => nav("/process")} disabled={(sum?.inbox ?? 0) === 0 || busy}>
          Разобрать вручную
        </PrimaryButton>

        {/* Archive / Trash */}
        <div className="row">
          <Button data-testid="tile-archived" style={{ flex: 1 }} onClick={() => nav("/box/archived")} variant="secondary">
            Архив ({sum?.archived ?? 0})
          </Button>
          <Button data-testid="tile-deleted" style={{ flex: 1 }} onClick={() => nav("/box/deleted")} variant="secondary">
            Корзина ({sum?.deleted ?? 0})
          </Button>
        </div>

        <div className="small">Инбокс = заметки без тегов. Авторазбор ставит системные теги и убирает заметки из инбокса.</div>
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
