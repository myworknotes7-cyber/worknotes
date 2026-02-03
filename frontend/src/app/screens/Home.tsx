import { useEffect, useRef, useState } from "react";

import AppShell from "../components/AppShell";

import { inboxAutoSort, undoAutoSort } from "../api/inbox";

import { getSummary, BoxesSummary } from "../api/boxes";

import { pinnedDomains, PinnedDomainFolder } from "../api/domains";

import { useNavigate } from "react-router-dom";

import * as Tooltip from "@radix-ui/react-tooltip";

import ToastUndo from "../components/ToastUndo";

import SettingsMenu from "../components/SettingsMenu";

import { useAutoProcessToast } from "../state/autoProcessToastContext";

import {
  ArchiveIcon,
  FileTextIcon,
  GearIcon,
  HandIcon,
  ImageIcon,
  InfoCircledIcon,
  Link2Icon,
  MagicWandIcon,
  ReloadIcon,
  SpeakerLoudIcon,
} from "@radix-ui/react-icons";



import { Button, Input } from "../../ui/primitives";


const LAST_AUTOSORT_RUN_KEY = "lastAutoSortRunId";

const PROGRESS_WIDTHS = [

  "w-[0%]",

  "w-[5%]",

  "w-[10%]",

  "w-[15%]",

  "w-[20%]",

  "w-[25%]",

  "w-[30%]",

  "w-[35%]",

  "w-[40%]",

  "w-[45%]",

  "w-[50%]",

  "w-[55%]",

  "w-[60%]",

  "w-[65%]",

  "w-[70%]",

  "w-[75%]",

  "w-[80%]",

  "w-[85%]",

  "w-[90%]",

  "w-[95%]",

  "w-[100%]",

];



export default function Home(props: { token: string }) {

  const nav = useNavigate();

  const [sum, setSum] = useState<BoxesSummary | null>(null);

  const [domains, setDomains] = useState<PinnedDomainFolder[]>([]);

  const [busy, setBusy] = useState(false);

  const [manualCount, setManualCount] = useState(0);

  const [toastOpen, setToastOpen] = useState(false);

  const [toastMsg, setToastMsg] = useState("");

  const [undoBusy, setUndoBusy] = useState(false);

  const { showToast, clearToast } = useAutoProcessToast();

  function startTelegramImport() {
    const tg = (window as any)?.Telegram?.WebApp;
    if (!tg?.sendData) {
      setToastMsg("Откройте приложение внутри Telegram.");
      setToastOpen(true);
      return;
    }
    try {
      tg.sendData(JSON.stringify({ action: "start_upload_session" }));
      setToastMsg("Откройте чат с ботом и отправьте файлы.");
      setToastOpen(true);
    } catch {
      setToastMsg("Не удалось запустить импорт.");
      setToastOpen(true);
    }
  }

  const [autoProgress, setAutoProgress] = useState<number | null>(null);

  const progressTimer = useRef<number | null>(null);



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



  useEffect(() => {

    return () => {

      if (progressTimer.current !== null) {

        window.clearInterval(progressTimer.current);

        progressTimer.current = null;

      }

    };

  }, []);



  function startProgress() {

    setAutoProgress(0);

    if (progressTimer.current !== null) {

      window.clearInterval(progressTimer.current);

    }

    progressTimer.current = window.setInterval(() => {

      setAutoProgress((prev) => {

        if (prev === null) return prev;

        return Math.min(prev + 7, 90);

      });

    }, 250);

  }



  function stopProgress() {

    if (progressTimer.current !== null) {

      window.clearInterval(progressTimer.current);

      progressTimer.current = null;

    }

    setAutoProgress(null);

  }



  async function runAuto() {

    if (busy) return;

    setBusy(true);

    startProgress();

    try {

      const res = await inboxAutoSort(props.token);

      if (!res) {

        throw new Error("Не удалось выполнить авторазбор");

      }

      const processedCount = Number(res.applied_count ?? res.total ?? 0);

      const failedCount = Number(res.skipped_count ?? 0);

      setManualCount(failedCount);

      showToast({ processedCount, failedCount });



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

      stopProgress();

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

      clearToast();

      setManualCount(0);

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



  function goCreateNote() {

    nav("/my-notes?create=1");

  }



  function goMyNotes() {

    nav("/my-notes");

  }



  const DOMAINS_PREVIEW_COUNT = 4;

  const domainRules = domains.filter((rule) => (rule.count ?? 0) > 0);

  const visibleDomains = domainRules.slice(0, DOMAINS_PREVIEW_COUNT);

  const hiddenCount = Math.max(0, domainRules.length - DOMAINS_PREVIEW_COUNT);

  const inboxCount = sum?.inbox ?? 0;

  const leftoverLabel =

    manualCount === 1 ? "заметка" : manualCount > 1 && manualCount < 5 ? "заметки" : "заметок";

  const timelineSections = [

    {

      title: "Сегодня",

      items: [

        { icon: <FileTextIcon width={18} height={18} className="text-[var(--muted)]" />, title: "Рабочие заметки.pdf", time: "12:40" },

        { icon: <SpeakerLoudIcon width={18} height={18} className="text-[var(--muted)]" />, title: "Новая запись встречи", time: "09:10" },

        { icon: <ImageIcon width={18} height={18} className="text-[var(--muted)]" />, title: "Фото с экрана", time: "08:25" },

      ],

    },

    {

      title: "Вчера",

      items: [

        { icon: <Link2Icon width={18} height={18} className="text-[var(--muted)]" />, title: "Ссылка на доклад", time: "19:18" },

        { icon: <FileTextIcon width={18} height={18} className="text-[var(--muted)]" />, title: "Конспект главы 3", time: "16:02" },

      ],

    },

  ];



  const autoProgressIndex = autoProgress === null

    ? 0

    : Math.min(PROGRESS_WIDTHS.length - 1, Math.max(0, Math.round(autoProgress / 5)));

  const autoProgressWidth = PROGRESS_WIDTHS[autoProgressIndex];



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

            className="md:w-[320px]"

          />

          <Button variant="secondary" className="w-full md:w-auto" onClick={goSearch} disabled={!globalQ.trim()}>
            Найти
          </Button>
        </div>



        <div className="grid gap-3 grid-cols-1 md:grid-cols-2">

          <Button

            variant="primary"
            className="w-full h-11"

            data-testid="home-create-note"

            onClick={goCreateNote}

          >

            Новая заметка

          </Button>

          <Button

            variant="secondary"
            className="w-full h-11"

            data-testid="home-my-notes"

            onClick={goMyNotes}

          >

            Мои заметки

          </Button>

        </div>



        <div className="grid gap-4 grid-cols-1 md:grid-cols-2">

          {/* Входящие */}

          <div className="card card-pad card-hero" data-testid="tile-inbox">

            <div className="flex flex-col gap-2">

              <div className="flex items-center gap-3">

                <div className="t-h2">Инбокс</div>

                <span className="pillAccent tileCount" data-testid="inbox-count">

                  {inboxCount}

                </span>

              </div>

              <div className="t-mute text-sm">без тегов · требуют разбора</div>

            </div>

            <div className="divider my-4" />

            <div className="flex flex-col gap-3">

              <Button

                variant="secondary"
                className="w-full h-11"

                onClick={() => nav("/process")}

                disabled={inboxCount === 0 || busy}

              >

                <HandIcon width={16} height={16} className="text-current opacity-85" />

                Разобрать вручную

              </Button>
              <Button
                variant="secondary"
                className="w-full h-11"
                onClick={startTelegramImport}
                data-testid="telegram-import"
              >
                📎 Загрузить из Telegram
              </Button>

              <Button

                variant="primary"
                className="w-full h-11"

                data-testid="autosort-run"

                onClick={runAuto}

                disabled={busy}

                title="Авторазбор отметит теги и уберёт заметки из Входящих"

              >

                <MagicWandIcon width={18} height={18} className="text-current opacity-90" />

                {busy ? "Разбираю…" : "Авторазобрать сейчас"}

              </Button>

              <p className="text-xs text-[var(--muted2)]">

                Заметки покидают Входящие, если получили хотя бы один тег{" "}

                <Tooltip.Provider>

                    <Tooltip.Root>

                      <Tooltip.Trigger asChild>

                      <span className="inline-flex items-center text-[12px] opacity-60 hover:opacity-100">

                        <InfoCircledIcon width={16} height={16} className="text-[var(--muted)]" />

                      </span>

                      </Tooltip.Trigger>

                    <Tooltip.Content

                      side="top"

                      align="center"

                      className="z-50 max-w-[260px] rounded-lg border border-[var(--glass-border)] bg-[var(--glass)] px-3 py-2 text-xs text-[var(--text)] shadow-[var(--shadow-md)] backdrop-blur-[var(--blur)]"

                    >

                      Входящие содержат только заметки без тегов.

                      <br />

                      Если теги добавлены — заметка перемещается в Библиотеку.

                      <Tooltip.Arrow className="fill-[var(--glass)]" />

                    </Tooltip.Content>

                  </Tooltip.Root>

                </Tooltip.Provider>

              </p>

              {manualCount > 0 ? (

                <p className="text-sm text-[var(--warn)]">

                  {manualCount} {leftoverLabel} не удалось обработать —{" "}

                  <a href="#/process" className="underline">

                    Ручной разбор

                  </a>

                </p>

              ) : null}

            </div>

          </div>



          {/* Domain rules */}

          <div className="card card-pad">

            <div className="flex items-center justify-between gap-4">

              <div className="t-h2">Доменные правила</div>

              <Button

                variant="ghost"
                className="h-9 w-10 justify-center px-0"

                aria-label="Настройки доменных правил"

                onClick={() => nav("/settings#domains")}

              >

                <GearIcon width={18} height={18} className="text-[var(--muted)]" />

              </Button>

            </div>

            <div className="h-[18px]" aria-hidden="true" />



            <div className="divider my-4" />

            {domainRules.length ? (

              <>

                <div className="flex flex-col gap-3">

                  {visibleDomains.map((d) => (

                    <Button

                      key={d.id}

                      type="button"

                      variant="secondary"
                      className="w-full h-11 justify-between px-3 text-left"

                      onClick={() => nav("/settings#domains")}

                      aria-label={`Открыть правило ${d.domain}`}

                    >

                      <div className="flex flex-col">

                        <span className="font-semibold">{d.domain}</span>

                        <span className="t-mute opacity-70">&rarr; {d.tag_name}</span>

                      </div>

                      <span className="pillAccent">({d.count})</span>

                    </Button>

                  ))}

                </div>



                {hiddenCount > 0 ? <div className="mt-3 text-xs text-[var(--muted2)]">+ ещё {hiddenCount}</div> : null}

              </>

            ) : (

              <div className="mt-4 text-sm text-[var(--muted2)]">Пока нет доменных правил.</div>

            )}

          </div>

        </div>



        {/* Timeline */}

        <div className="flex flex-col gap-4">

          {timelineSections.map((section) => (

            <div key={section.title} className="flex flex-col gap-2">

              <div className="t-sub">{section.title}</div>

              <div className="list">

                {section.items.map((item) => (

                  <div

                    key={`${section.title}-${item.title}-${item.time}`}

                    className="list-row"

                  >

                    <span className="text-sm">{item.icon}</span>

                    <span className="flex-1 text-sm">{item.title}</span>

                    <span className="t-mute text-xs">{item.time}</span>

                  </div>

                ))}

              </div>

            </div>

          ))}

        </div>



        <div className="t-mute">

          Инбокс = заметки без тегов. Авторазбор ставит системные теги и убирает заметки из инбокса.

        </div>



        <Button variant="secondary" className="w-full h-12 bg-[var(--sheen)] hover:-translate-y-[1px] hover:shadow-[var(--shadow-sm)]" onClick={() => nav("/library")}

        >

          <ArchiveIcon width={18} height={18} className="text-current opacity-80" />

          Библиотека (Все заметки)

        </Button>

      </div>



      {/* Off-screen counters for e2e selectors that still rely on tile-* ids. */}

      <div

        aria-hidden="true"

        className="absolute left-[-10000px] top-0 w-px h-px overflow-hidden"

      >

        <div data-testid="tile-video">

          <span className="tileCount">{sum?.video ?? 0}</span>

        </div>

        <div data-testid="tile-audio">

          <span className="tileCount">{sum?.audio ?? 0}</span>

        </div>

        <div data-testid="tile-photo">

          <span className="tileCount">{sum?.photo ?? 0}</span>

        </div>

        <div data-testid="tile-doc">

          <span className="tileCount">{sum?.doc ?? 0}</span>

        </div>

        <div data-testid="tile-linkfile">

          <span className="tileCount">{sum?.linkfile ?? 0}</span>

        </div>

        <div data-testid="tile-archived">{sum?.archived ?? 0}</div>

        <div data-testid="tile-deleted">{sum?.deleted ?? 0}</div>

      </div>



      {autoProgress !== null ? (

        <div className="fixed inset-0 z-50 pointer-events-none flex items-center justify-center">

          <div className="pointer-events-auto w-[360px] max-w-[92vw] rounded-lg bg-[var(--overlay-strong)] p-5 text-[var(--text)] shadow-xl backdrop-blur-lg">

            <div className="flex items-center gap-2 text-sm font-semibold">

              <ReloadIcon width={16} height={16} className="text-[var(--muted)]" />

              Авторазбор запущен…

            </div>

            <div className="mt-3 h-2 w-full rounded-full bg-[var(--progress-track)]">

              <div

                className={`h-full rounded-full bg-[var(--progress-fill)] transition-all ${autoProgressWidth}`}

              />

            </div>

            <div className="mt-2 text-xs text-[var(--muted)]">{autoProgress}%</div>

          </div>

        </div>

      ) : null}



      <ToastUndo open={toastOpen} message={toastMsg} onClose={() => setToastOpen(false)} />

    </AppShell>

  );

}









