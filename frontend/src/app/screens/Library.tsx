import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import AppShell from "../components/AppShell";
import SettingsMenu from "../components/SettingsMenu";
import SideSheet from "../components/SideSheet";
import { Button, Card, Checkbox, Input, Radio } from "../../ui/primitives";
import { listNotes, type NoteItem } from "../api/notes";
import { HttpError } from "../api/http";

type StatusFilter = "all" | "inbox" | "archived" | "deleted";

type ItemType = "video" | "audio" | "doc" | "photo" | "linkfile";

type LibraryItem = NoteItem;

const STATUS_OPTIONS: Array<{ value: StatusFilter; label: string }> = [
  { value: "all", label: "Все" },
  { value: "inbox", label: "Входящие" },
  { value: "archived", label: "Архив" },
  { value: "deleted", label: "Удалено" },
];

const TYPE_OPTIONS: Array<{ value: ItemType; label: string }> = [
  { value: "video", label: "Видео" },
  { value: "audio", label: "Аудио" },
  { value: "doc", label: "Документы" },
  { value: "photo", label: "Фото" },
  { value: "linkfile", label: "Ссылки/файлы" },
];

const PAGE_SIZE = 30;

const TYPE_TAGS: Record<ItemType, string> = {
  video: "#video",
  audio: "#audio",
  doc: "#doc",
  photo: "#photo",
  linkfile: "#linkfile",
};

function labelForType(note: NoteItem): string {
  const raw = (note.type || "").toLowerCase();
  if (raw === "document") return "Документы";
  if (raw === "photo") return "Фото";
  if (raw === "video") return "Видео";
  if (raw === "audio" || raw === "voice") return "Аудио";
  if (raw === "link") return "Ссылки/файлы";
  return raw || "Другое";
}

function titleForItem(note: NoteItem): string {
  return note.file_name || note.text_preview || "Файл";
}

export default function Library(props: { token: string }) {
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
    doc: false,
    photo: false,
    linkfile: false,
  });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [draftStatus, setDraftStatus] = useState<StatusFilter>(initialStatus);
  const [draftTypes, setDraftTypes] = useState<Record<ItemType, boolean>>({
    video: false,
    audio: false,
    doc: false,
    photo: false,
    linkfile: false,
  });
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailItem, setDetailItem] = useState<LibraryItem | null>(null);

  const [items, setItems] = useState<LibraryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [listBusy, setListBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestSeq = useRef(0);

  function updateStatus(next: StatusFilter) {
    setStatus(next);
    const nextParams = new URLSearchParams(params);
    if (next === "all") nextParams.delete("status");
    else nextParams.set("status", next);
    setParams(nextParams, { replace: true });
  }

  function toggleDraftType(key: ItemType) {
    setDraftTypes((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function applyFilters() {
    setFiltersOpen(false);
    setStatus(draftStatus);
    setTypeFilters(draftTypes);
  }

  function resetFilters() {
    const emptyTypes = { video: false, audio: false, doc: false, photo: false, linkfile: false };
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

  const filteredTags = useMemo(() => {
    const activeTypes = Object.entries(typeFilters)
      .filter(([, enabled]) => enabled)
      .map(([value]) => value as ItemType);
    return activeTypes.map((t) => TYPE_TAGS[t]);
  }, [typeFilters]);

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
    setPage(1);
  }, [status, query, filteredTags.join(",")]);

  useEffect(() => {
    const controller = new AbortController();
    const t = window.setTimeout(() => {
      void load(1, true, controller.signal);
    }, 300);
    return () => {
      window.clearTimeout(t);
      controller.abort();
    };
  }, [status, query, filteredTags.join(","), props.token]);

  const activeTypeLabels = TYPE_OPTIONS.filter((opt) => typeFilters[opt.value]).map((opt) => opt.label);
  const activePills = [
    status !== "all" ? STATUS_OPTIONS.find((opt) => opt.value === status)?.label ?? status : null,
    ...activeTypeLabels,
  ].filter(Boolean) as string[];

  async function load(nextPage: number, reset: boolean, signal?: AbortSignal) {
    const reqId = ++requestSeq.current;
    setBusy(true);
    setListBusy(true);
    setError(null);
    try {
      const res = await listNotes(
        {
          status: status === "all" ? "all" : status,
          q: query.trim() || undefined,
          tags: filteredTags,
          page: nextPage,
          page_size: PAGE_SIZE,
        },
        props.token,
        signal
      );
      if (signal?.aborted || reqId !== requestSeq.current) return;
      setTotal(res.total);
      if (reset) setItems(res.items);
      else setItems((prev) => [...prev, ...res.items]);
    } catch (e: any) {
      if (signal?.aborted || reqId !== requestSeq.current) return;
      if (e instanceof HttpError) {
        setError(e.message || "Ошибка загрузки.");
      } else {
        setError("Ошибка сети. Попробуйте ещё раз.");
      }
    } finally {
      if (reqId === requestSeq.current) {
        setBusy(false);
        setListBusy(false);
      }
    }
  }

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
              {total} элементов {listBusy ? <span className="wn-spinner" aria-hidden="true" /> : null}
            </div>
          </div>

          <div className="mt-4 flex max-h-[70vh] flex-col gap-1 overflow-y-auto">
            {error ? (
              <div className="rounded-lg border border-[var(--border)] p-4 text-sm text-[var(--danger)]">
                {error}
              </div>
            ) : null}

            {items.map((item) => (
              <div key={item.id} className="wn-row px-3 py-2">
                <div className="flex items-center gap-3">
                  <div className="flex flex-col">
                    <span className="text-sm font-medium">{titleForItem(item)}</span>
                    <span className="text-xs text-[var(--muted2)]">{labelForType(item)}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {(item.type || "").toLowerCase() === "audio" || (item.type || "").toLowerCase() === "voice" ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => openDetail(item)}
                      aria-label="Прослушать"
                    >
                      Прослушать
                    </Button>
                  ) : null}
                  <span className="wn-muted text-xs">{new Date(item.created_at).toLocaleString()}</span>
                </div>
              </div>
            ))}

            {!items.length && !listBusy && !error ? (
              <div className="rounded-lg border border-[var(--border)] p-4 text-sm text-[var(--muted)]">
                Ничего не найдено.
              </div>
            ) : null}
          </div>

          {items.length < total ? (
            <div className="mt-3">
              <Button
                className="w-full"
                onClick={async () => {
                  if (busy) return;
                  const next = page + 1;
                  setPage(next);
                  await load(next, false);
                }}
                disabled={busy}
              >
                Показать ещё
              </Button>
            </div>
          ) : null}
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
                    <Checkbox checked={draftTypes[opt.value]} onChange={() => toggleDraftType(opt.value)} />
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
              <button type="button" className="pill" onClick={resetFilters}>
                Сбросить всё
              </button>
              <button type="button" className="pill" onClick={applyFilters}>
                Применить
              </button>
            </div>
          </div>
        </SideSheet>

        <SideSheet isOpen={detailOpen} onClose={closeDetail} title="Просмотр">
          {detailItem ? (
            <Card className="p-3">
              <div className="small muted">Дата: {new Date(detailItem.created_at).toLocaleString()}</div>
              <div className="font-semibold mt-2">{titleForItem(detailItem)}</div>
              <div className="small mt-2">Тип: {labelForType(detailItem)}</div>
              <div className="small mt-1">Статус: {detailItem.status}</div>
              {detailItem.text_preview ? (
                <div className="small mt-2 whitespace-pre-wrap">{detailItem.text_preview}</div>
              ) : null}
              {detailItem.url ? (
                <a href={detailItem.url} target="_blank" rel="noreferrer" className="small muted block mt-2">
                  {detailItem.url}
                </a>
              ) : null}
            </Card>
          ) : null}
        </SideSheet>
      </div>
    </AppShell>
  );
}
