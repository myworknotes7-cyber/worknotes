import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import AppShell from "../components/AppShell";
import SettingsMenu from "../components/SettingsMenu";
import SideSheet from "../components/SideSheet";
import { Button, Card, Checkbox, Input, Radio } from "../../ui/primitives";
import { Code2, FileText, Headphones, Image as ImageIcon, Link2, Video } from "lucide-react";

type StatusFilter = "all" | "inbox" | "archived" | "deleted";

type ItemType = "video" | "audio" | "document" | "photo" | "code";

type LibraryItem = {
  id: string;
  title: string;
  time: string;
  status: StatusFilter;
  type: ItemType;
  icon: ReactNode;
};

const STATUS_OPTIONS: Array<{ value: StatusFilter; label: string }> = [
  { value: "all", label: "Все" },
  { value: "inbox", label: "Входящие" },
  { value: "archived", label: "Архив" },
  { value: "deleted", label: "Удалено" },
];

const TYPE_OPTIONS: Array<{ value: ItemType; label: string }> = [
  { value: "video", label: "Видео" },
  { value: "audio", label: "Аудио" },
  { value: "document", label: "Документы" },
  { value: "photo", label: "Фото" },
  { value: "code", label: "Код" },
];

const ITEMS: LibraryItem[] = [
  { id: "1", title: "Рабочие заметки.pdf", time: "12:40", status: "inbox", type: "document", icon: <FileText size={18} strokeWidth={1.5} className="text-[var(--muted)]" /> },
  { id: "2", title: "Новая запись встречи", time: "09:10", status: "inbox", type: "audio", icon: <Headphones size={18} strokeWidth={1.5} className="text-[var(--muted)]" /> },
  { id: "3", title: "Фото с экрана", time: "08:25", status: "inbox", type: "photo", icon: <ImageIcon size={18} strokeWidth={1.5} className="text-[var(--muted)]" /> },
  { id: "4", title: "Ссылка на доклад", time: "19:18", status: "archived", type: "document", icon: <Link2 size={18} strokeWidth={1.5} className="text-[var(--muted)]" /> },
  { id: "5", title: "Конспект главы 3", time: "16:02", status: "archived", type: "document", icon: <FileText size={18} strokeWidth={1.5} className="text-[var(--muted)]" /> },
  { id: "6", title: "Черновик скрипта", time: "10:11", status: "deleted", type: "code", icon: <Code2 size={18} strokeWidth={1.5} className="text-[var(--muted)]" /> },
  { id: "7", title: "Демо-видео", time: "14:33", status: "archived", type: "video", icon: <Video size={18} strokeWidth={1.5} className="text-[var(--muted)]" /> },
];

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

export default function Library() {
  const [params, setParams] = useSearchParams();
  const statusParam = params.get("status");
  const initialStatus: StatusFilter = STATUS_OPTIONS.some((opt) => opt.value === statusParam)
    ? (statusParam as StatusFilter)
    : "all";

  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>(initialStatus);
  const [typeFilters, setTypeFilters] = useState<Record<ItemType, boolean>>({
    video: false,
    audio: false,
    document: false,
    photo: false,
    code: false,
  });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filtersApplying, setFiltersApplying] = useState(false);
  const [progressValue, setProgressValue] = useState(0);
  const [draftStatus, setDraftStatus] = useState<StatusFilter>(initialStatus);
  const [draftTypes, setDraftTypes] = useState<Record<ItemType, boolean>>({
    video: false,
    audio: false,
    document: false,
    photo: false,
    code: false,
  });
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailItem, setDetailItem] = useState<LibraryItem | null>(null);
  const progressTimer = useRef<number | null>(null);

  function updateStatus(next: StatusFilter) {
    setStatus(next);
    const nextParams = new URLSearchParams(params);
    if (next === "all") nextParams.delete("status");
    else nextParams.set("status", next);
    setParams(nextParams, { replace: true });
  }

  function toggleType(key: ItemType) {
    setTypeFilters((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function toggleDraftType(key: ItemType) {
    setDraftTypes((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function startProgress() {
    setProgressValue(0);
    if (progressTimer.current !== null) {
      window.clearInterval(progressTimer.current);
    }
    progressTimer.current = window.setInterval(() => {
      setProgressValue((prev) => Math.min(prev + 8, 92));
    }, 120);
  }

  function stopProgress() {
    if (progressTimer.current !== null) {
      window.clearInterval(progressTimer.current);
      progressTimer.current = null;
    }
    setProgressValue(100);
    window.setTimeout(() => setProgressValue(0), 200);
  }

  function applyFilters() {
    if (filtersApplying) return;
    setFiltersOpen(false);
    setFiltersApplying(true);
    startProgress();
    setStatus(draftStatus);
    setTypeFilters(draftTypes);
    window.setTimeout(() => {
      stopProgress();
      setFiltersApplying(false);
    }, 1400);
  }

  function resetFilters() {
    const emptyTypes = { video: false, audio: false, document: false, photo: false, code: false };
    setDraftStatus("all");
    setDraftTypes(emptyTypes);
    setStatus("all");
    setTypeFilters(emptyTypes);
    setFiltersOpen(false);
    const nextParams = new URLSearchParams(params);
    nextParams.delete("status");
    setParams(nextParams, { replace: true });
  }

  function openDetail(item: LibraryItem) {
    setDetailItem(item);
    setDetailOpen(true);
  }

  function closeDetail() {
    setDetailOpen(false);
  }

  const filteredItems = useMemo(() => {
    const activeTypes = Object.entries(typeFilters)
      .filter(([, enabled]) => enabled)
      .map(([value]) => value as ItemType);

    return ITEMS.filter((item) => {
      if (status !== "all" && item.status !== status) return false;
      if (query.trim() && !item.title.toLowerCase().includes(query.trim().toLowerCase())) return false;
      if (activeTypes.length && !activeTypes.includes(item.type)) return false;
      return true;
    });
  }, [query, status, typeFilters]);

  useEffect(() => {
    if (initialStatus !== status) {
      setStatus(initialStatus);
    }
  }, [initialStatus, status]);

  useEffect(() => {
    setDraftStatus(status);
  }, [status]);

  useEffect(() => {
    setDraftTypes(typeFilters);
  }, [typeFilters]);

  useEffect(() => {
    return () => {
      if (progressTimer.current !== null) {
        window.clearInterval(progressTimer.current);
      }
    };
  }, []);

  const activeTypeLabels = TYPE_OPTIONS.filter((opt) => typeFilters[opt.value]).map((opt) => opt.label);
  const activePills = [
    status !== "all" ? STATUS_OPTIONS.find((opt) => opt.value === status)?.label ?? status : null,
    ...activeTypeLabels,
  ].filter(Boolean) as string[];

  const progressIndex = Math.min(
    PROGRESS_WIDTHS.length - 1,
    Math.max(0, Math.round(progressValue / 5))
  );
  const progressWidth = PROGRESS_WIDTHS[progressIndex];

  return (
    <AppShell title="Библиотека" back backFallback="/" right={<SettingsMenu />}>
      <div className="flex flex-col gap-6">
        <Input
          id="library-search"
          name="library-search"
          placeholder="Поиск по библиотеке…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Поиск по библиотеке"
          className="bg-[var(--control-bg)] text-[var(--text)] placeholder:text-[var(--muted2)] border-[var(--control-border)] shadow-none focus-visible:(shadow-[var(--ring)] border-[var(--control-border-focus)])"
        />

        <div className="flex flex-wrap items-center gap-2">
          {activePills.map((pill) => (
            <button
              key={pill}
              type="button"
              className="pill"
              onClick={() => {
                if (STATUS_OPTIONS.some((opt) => opt.label === pill)) {
                  updateStatus("all");
                } else {
                  const typeEntry = TYPE_OPTIONS.find((opt) => opt.label === pill);
                  if (typeEntry) {
                    setTypeFilters((prev) => ({ ...prev, [typeEntry.value]: false }));
                  }
                }
              }}
            >
              {pill} ?
            </button>
          ))}
          {activePills.length ? (
            <button type="button" className="pill" onClick={resetFilters}>
              Сбросить всё
            </button>
          ) : null}
          <button
            type="button"
            className="pill"
            onClick={() => setFiltersOpen(true)}
            aria-expanded={filtersOpen}
          >
            Фильтры ?
          </button>
        </div>

        <div className="wn-surface p-4">
          <div className="flex items-center justify-between">
            <div className="wn-title">Результаты</div>
            <div className="wn-muted text-xs">
              {filteredItems.length} элементов {filtersApplying ? <span className="wn-spinner" aria-hidden="true" /> : null}
            </div>
          </div>

          {filtersApplying ? (
            <div className="wn-progress">
              <div className={`wn-progress-bar ${progressWidth}`} />
            </div>
          ) : null}

          <div className="mt-4 flex max-h-[70vh] flex-col gap-1 overflow-y-auto">
            {filteredItems.map((item) => (
              <div key={item.id} className="wn-row px-3 py-2">
                <div className="flex items-center gap-3">
                  <span className="text-sm">{item.icon}</span>
                  <div className="flex flex-col">
                    <span className="text-sm font-medium">{item.title}</span>
                    <span className="text-xs text-[var(--muted2)]">{item.type}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {item.type === "audio" ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => openDetail(item)}
                      aria-label="???????"
                    >
                      ???????
                    </Button>
                  ) : null}
                  <span className="wn-muted text-xs">{item.time}</span>
                </div>
              </div>
            ))}

            {!filteredItems.length ? (
              <div className="rounded-lg border border-[var(--border)] p-4 text-sm text-[var(--muted)]">
                Ничего не найдено.
              </div>
            ) : null}
          </div>
        </div>

        <SideSheet isOpen={filtersOpen} onClose={() => setFiltersOpen(false)} title="Фильтры">
          <div className="col gap-4">
            <div>
              <div className="text-xs uppercase tracking-widest text-[var(--muted2)]">Статус</div>
              <div className="mt-2 flex flex-col gap-2">
                {STATUS_OPTIONS.map((opt) => (
                  <label key={opt.value} className="flex items-center gap-2 text-sm text-[var(--text)]">
                    <Radio
                      name="status"
                      value={opt.value}
                      checked={draftStatus === opt.value}
                      onChange={() => setDraftStatus(opt.value)}
                    />
                    {opt.label}
                  </label>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs uppercase tracking-widest text-[var(--muted2)]">Тип</div>
              <div className="mt-2 flex flex-col gap-2">
                {TYPE_OPTIONS.map((opt) => (
                  <label key={opt.value} className="flex items-center gap-2 text-sm text-[var(--text)]">
                    <Checkbox
                      checked={draftTypes[opt.value]}
                      onChange={() => toggleDraftType(opt.value)}
                    />
                    {opt.label}
                  </label>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs uppercase tracking-widest text-[var(--muted2)]">Домены</div>
              <div className="mt-2 text-sm text-[var(--muted)]">Секция будет доступна позже.</div>
            </div>

            <div className="row gap-2.5 mt-2">
              <button type="button" className="pill" onClick={resetFilters} disabled={filtersApplying}>
                Сбросить всё
              </button>
              <button type="button" className="pill" onClick={applyFilters} disabled={filtersApplying}>
                Применить
              </button>
            </div>
          </div>
        </SideSheet>

        <SideSheet isOpen={detailOpen} onClose={closeDetail} title="????????">
          {detailItem ? (
            <Card className="p-3">
              <div className="small muted">?????: {detailItem.time}</div>
              <div className="font-semibold mt-2">{detailItem.title}</div>
              <div className="small mt-2">???: {detailItem.type}</div>
              <div className="small mt-1">??????: {detailItem.status}</div>
            </Card>
          ) : null}
        </SideSheet>
      </div>
    </AppShell>
  );
}

