import { useEffect, useState } from "react";
import AppShell from "../components/AppShell";
import { inboxAutoSort, undoAutoSort } from "../api/inbox";
import { getSummary, BoxesSummary } from "../api/boxes";
import { pinnedDomains, PinnedDomainFolder } from "../api/domains";
import { useNavigate } from "react-router-dom";
import ToastUndo from "../components/ToastUndo";

import { Input } from "../../ui/primitives";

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

  async function runAuto() {
    if (busy) return;
    setBusy(true);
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
  const timelineSections = [
    {
      title: "Сегодня",
      items: [
        { icon: "📄", title: "Рабочие заметки.pdf", time: "12:40" },
        { icon: "🎧", title: "Новая запись встречи", time: "09:10" },
        { icon: "🖼️", title: "Фото с экрана", time: "08:25" },
      ],
    },
    {
      title: "Вчера",
      items: [
        { icon: "🔗", title: "Ссылка на доклад", time: "19:18" },
        { icon: "📄", title: "Конспект главы 3", time: "16:02" },
      ],
    },
  ];

  return (
    <AppShell
      title="WorkNotes"
      right={
        <button
          aria-label="Settings"
          onClick={() => nav("/settings")}
          className="wn-btn h-9 w-10 justify-center px-0 text-white hover:bg-white/10"
          data-testid="settings-open"
        >
          ⚙
        </button>
      }
    >
      <div className="flex flex-col gap-6">
        {/* Global search */}
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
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
            className="bg-white/5 text-white placeholder:text-white/40 border-white/10 shadow-none focus-visible:ring-white/20"
          />
          <button className="wn-btn w-full md:w-auto" onClick={goSearch} disabled={!globalQ.trim()}>
            Найти
          </button>
        </div>

        {/* Inbox focus */}
        <div className="wn-surface p-4 md:p-5">
          <div className="flex items-center justify-between gap-6">
            <div>
              <div className="wn-title">Инбокс</div>
              <div className="wn-muted">Без тегов · Требуют разбора</div>
            </div>
            <div className="text-3xl font-semibold">{sum?.inbox ?? 0}</div>
          </div>
          <div className="wn-divider my-4" />
          <div className="flex flex-col gap-3">
            <button
              className="wn-btn-primary w-full"
              onClick={() => nav("/process")}
              disabled={(sum?.inbox ?? 0) === 0 || busy}
            >
              Разобрать вручную
            </button>
            <button
              className="wn-btn-primary w-full"
              data-testid="autosort-run"
              onClick={runAuto}
              disabled={busy}
            >
              {busy ? "Разбираю…" : "Авторазобрать сейчас"}
            </button>
            {lastAutoMsg ? <div className="wn-muted">{lastAutoMsg}</div> : null}
          </div>
        </div>

        {/* Domain folders (compact + expandable with internal scroll) */}
        {domains.length ? (
          <div className="wn-surface p-5 md:p-6">
            <div className="flex items-center justify-between gap-4">
              <div className="wn-title">Доменные папки</div>
              <button
                className="wn-btn h-9 w-10 justify-center px-0 text-white hover:bg-white/10"
                aria-label="Настройки доменных правил"
                onClick={() => nav("/settings#domains")}
              >
                ⚙
              </button>
            </div>

            <div className="wn-muted mt-2">
              Закреплённые правила доменов. Открытие — это фильтр по тегу.
            </div>

            <div
              className="mt-3 flex flex-col gap-1"
              style={{
                maxHeight: domainsExpanded ? 320 : undefined,
                overflowY: domainsExpanded ? "auto" : "visible",
                paddingRight: domainsExpanded ? 2 : 0,
              }}
            >
              {visibleDomains.map((d) => (
                <button
                  key={d.id}
                  className="wn-row px-3 py-2 text-left"
                  onClick={() => nav(`/box/tag/${encodeURIComponent(d.tag_name)}`)}
                >
                  <div className="flex flex-col">
                    <span className="font-semibold">{d.domain}</span>
                    <span className="wn-muted">В· {d.tag_name}</span>
                  </div>
                  <span className="wn-chip">({d.count})</span>
                </button>
              ))}
            </div>

            {hiddenCount > 0 ? (
              <div className="mt-3">
                <button className="wn-btn" onClick={() => setDomainsExpanded((v) => !v)}>
                  {domainsExpanded ? "Свернуть ▴" : `Показать ещё ${hiddenCount} ▾`}
                </button>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Timeline */}
        <div className="flex flex-col gap-4">
          {timelineSections.map((section) => (
            <div key={section.title} className="flex flex-col gap-2">
              <div className="wn-muted text-xs uppercase tracking-widest">{section.title}</div>
              <div className="flex flex-col">
                {(section.title === "Сегодня" ? section.items.slice(0, 2) : section.items.slice(0, 1)).map((item) => (
                  <div
                    key={`${section.title}-${item.title}-${item.time}`}
                    className="flex items-center gap-2 border-b border-white/5 py-1.5 last:border-b-0"
                  >
                    <span className="text-sm">{item.icon}</span>
                    <span className="flex-1 text-sm">{item.title}</span>
                    <span className="wn-muted text-xs">{item.time}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
          <button className="text-left text-xs text-white/50 hover:text-white" onClick={() => nav("/box/inbox")}>
            Показать всё →
          </button>
        </div>

        <div className="wn-muted">
          Инбокс = заметки без тегов. Авторазбор ставит системные теги и убирает заметки из инбокса.
        </div>

        {/* Archive / Trash */}
        <div className="flex flex-row gap-3">
          <button
            className="flex w-full flex-1 items-center justify-between rounded-xl border border-white/10 px-4 py-2 text-sm text-white/70 transition hover:border-white/20 hover:text-white"
            data-testid="tile-archived"
            onClick={() => nav("/box/archived")}
          >
            <span>Архив</span>
            <span className="text-xs text-white/50">{sum?.archived ?? 0}</span>
          </button>
          <button
            className="flex w-full flex-1 items-center justify-between rounded-xl border border-white/10 px-4 py-2 text-sm text-white/70 transition hover:border-white/20 hover:text-white"
            data-testid="tile-deleted"
            onClick={() => nav("/box/deleted")}
          >
            <span>Корзина</span>
            <span className="text-xs text-white/50">{sum?.deleted ?? 0}</span>
          </button>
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
