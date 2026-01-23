import { useEffect, useState } from "react";
import AppShell from "../components/AppShell";
import { inboxAutoSort, undoAutoSort } from "../api/inbox";
import { getSummary, BoxesSummary } from "../api/boxes";
import { pinnedDomains, PinnedDomainFolder } from "../api/domains";
import { useNavigate } from "react-router-dom";
import ToastUndo from "../components/ToastUndo";
import SettingsMenu from "../components/SettingsMenu";
import AutoProcessToast, { AutoSortResult } from "../components/AutoProcessToast";

import { Input } from "../../ui/primitives";

const LAST_AUTOSORT_RUN_KEY = "lastAutoSortRunId";
const LAST_AUTOSORT_TOAST_KEY = "lastAutoSortToast";

export default function Home(props: { token: string }) {
  const nav = useNavigate();
  const [sum, setSum] = useState<BoxesSummary | null>(null);
  const [domains, setDomains] = useState<PinnedDomainFolder[]>([]);
  const [busy, setBusy] = useState(false);
  const [toastState, setToastState] = useState<{
    results: AutoSortResult;
    manualCount: number;
  } | null>(() => {
    try {
      const raw = localStorage.getItem(LAST_AUTOSORT_TOAST_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as { results: AutoSortResult; manualCount: number };
    } catch {
      return null;
    }
  });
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

  async function refresh() {
    const [s, d] = await Promise.all([getSummary(props.token), pinnedDomains(props.token)]);
    setSum(s);
    setDomains(d);
  }

  useEffect(() => {
    refresh();
  }, [props.token]);

  function persistToastState(state: { results: AutoSortResult; manualCount: number } | null) {
    try {
      if (!state) {
        localStorage.removeItem(LAST_AUTOSORT_TOAST_KEY);
      } else {
        localStorage.setItem(LAST_AUTOSORT_TOAST_KEY, JSON.stringify(state));
      }
    } catch {
      // ignore storage issues
    }
  }

  async function runAuto() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await inboxAutoSort(props.token);
      if (!res) {
        throw new Error("Не удалось выполнить авторазбор");
      }
      const stats: AutoSortResult = {
        video: res.video,
        audio: res.audio,
        photo: res.photo,
        document: res.document,
        linkfile: res.linkfile,
      };
      const nextToast = {
        results: stats,
        manualCount: Number(res.skipped_count ?? 0),
      };
      setToastState(nextToast);
      persistToastState(nextToast);

      const runId = res.run_id ?? null;
      try {
        if (runId) localStorage.setItem(LAST_AUTOSORT_RUN_KEY, runId);
        else localStorage.removeItem(LAST_AUTOSORT_RUN_KEY);
      } catch {
        // ignore storage issues
      }
      setLastRunId(runId);

      await refresh();
    } catch (e: any) {
      setToastMsg(e?.message ?? "Не удалось выполнить авторазбор");
      setToastOpen(true);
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
      setToastState(null);
      persistToastState(null);
      setToastMsg("Авторазбор отменён.");
      setToastOpen(true);
      await refresh();
    } finally {
      setUndoBusy(false);
    }
  }

  function goSearch() {
    const q = globalQ.trim();
    const qs = new URLSearchParams();
    if (q) qs.set("q", q);
    qs.set("status", "all");
    nav(`/box/all?${qs.toString()}`);
  }

  const DOMAINS_PREVIEW_COUNT = 4;
  const domainRules = domains.filter((rule) => (rule.count ?? 0) > 0);
  const visibleDomains = domainRules.slice(0, DOMAINS_PREVIEW_COUNT);
  const hiddenCount = Math.max(0, domainRules.length - DOMAINS_PREVIEW_COUNT);
  const inboxCount = sum?.inbox ?? 0;
  const toastData = toastState?.results ?? null;
  const manualCount = toastState?.manualCount ?? 0;
  const leftoverLabel =
    manualCount === 1 ? "заметка" : manualCount > 1 && manualCount < 5 ? "заметки" : "заметок";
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
    <AppShell title="WorkNotes" right={<SettingsMenu />}>
      <div className="flex flex-col gap-6">
        {/* Global search */}
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <Input
            id="global-search-input"
            name="global-search"
            placeholder="Быстро найти…"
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

        <div className="grid gap-4 grid-cols-1 md:grid-cols-2">
          {/* Inbox focus */}
          <div className="wn-surface p-4 md:p-5">
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-3">
                <div className="wn-title">Инбокс</div>
                <span className="wn-chip" data-testid="inbox-count">
                  {inboxCount}
                </span>
              </div>
              <div className="wn-muted text-sm">без тегов · требуют разбора</div>
            </div>
            <div className="wn-divider my-4" />
            <div className="flex flex-col gap-3">
              <button
                className="wn-btn-primary w-full"
                onClick={() => nav("/process")}
                disabled={inboxCount === 0 || busy}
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
              <p className="text-xs text-white/50">
                Заметки покидают Inbox, если получили хотя бы один тег.
              </p>
              {manualCount > 0 ? (
                <p className="text-sm text-yellow-400">
                  {manualCount} {leftoverLabel} не удалось обработать —{" "}
                  <a href="#/process" className="underline">
                    Ручной разбор
                  </a>
                </p>
              ) : null}
            </div>
          </div>

          {/* Domain rules */}
          {domainRules.length ? (
            <div className="wn-surface p-4 md:p-5">
              <div className="flex items-center justify-between gap-4">
                <div className="wn-title">Доменные правила</div>
                <button
                  className="wn-btn h-9 w-10 justify-center px-0 text-white hover:bg-white/10"
                  aria-label="Настройки доменных правил"
                  onClick={() => nav("/settings#domains")}
                >
                  ⚙
                </button>
              </div>

              <div className="mt-3 flex flex-col gap-1">
                {visibleDomains.map((d) => (
                  <div key={d.id} className="wn-row cursor-default px-3 py-2 text-left hover:bg-transparent">
                    <div className="flex flex-col">
                      <span className="font-semibold">{d.domain}</span>
                      <span className="wn-muted">→ {d.tag_name}</span>
                    </div>
                    <span className="wn-chip">({d.count})</span>
                  </div>
                ))}
              </div>

              {hiddenCount > 0 ? <div className="mt-3 text-xs text-white/50">+ ещё {hiddenCount}</div> : null}
            </div>
          ) : null}
        </div>

        {/* Timeline */}
        <div className="flex flex-col gap-4">
          {timelineSections.map((section) => (
            <div key={section.title} className="flex flex-col gap-2">
              <div className="wn-muted text-xs uppercase tracking-widest">{section.title}</div>
              <div className="flex flex-col">
                {section.items.map((item) => (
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
        </div>

        <div className="wn-muted">
          Инбокс = заметки без тегов. Авторазбор ставит системные теги и убирает заметки из инбокса.
        </div>

        <button className="wn-btn w-full" onClick={() => nav("/library")}>
          Библиотека (Все заметки)
        </button>
      </div>

      {toastData ? (
        <AutoProcessToast
          results={toastData}
          onUndo={undoBusy ? undefined : onUndoAutoSort}
          onView={() => nav("/library?updated=last-run")}
          onClose={() => {
            setToastState(null);
            persistToastState(null);
          }}
        />
      ) : null}

      <ToastUndo open={toastOpen} message={toastMsg} onClose={() => setToastOpen(false)} />
    </AppShell>
  );
}
