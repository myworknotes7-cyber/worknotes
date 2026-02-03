import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import AppShell from "../components/AppShell";
import SettingsMenu from "../components/SettingsMenu";
import SideSheet from "../components/SideSheet";
import { Button, Card, Checkbox, Input, Radio, Select } from "../../ui/primitives";
import { listNotes, type NoteItem } from "../api/notes";
import {
  createFolder,
  listFolders,
  moveNoteToFolder,
  type NoteFolder,
} from "../api/folders";
import {
  acceptObservedPattern,
  dismissObservedPattern,
  getObservedPatternSuggestion,
  ignoreObservedPattern,
  type ObservedPatternSuggestion,
} from "../api/observedPatterns";
import { HttpError } from "../api/http";

type StatusFilter = "all" | "inbox" | "archived" | "deleted";

type ItemType = "video" | "audio" | "doc" | "photo" | "linkfile";

type LibraryItem = NoteItem;
type FolderFilter = "all" | "none" | number;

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
  const [folders, setFolders] = useState<NoteFolder[]>([]);
  const [folderFilter, setFolderFilter] = useState<FolderFilter>("all");
  const [createFolderOpen, setCreateFolderOpen] = useState(false);
  const [folderName, setFolderName] = useState("");
  const [folderMatcherType, setFolderMatcherType] = useState<"domain" | "file_ext" | "mime">("domain");
  const [folderMatcherValue, setFolderMatcherValue] = useState("");
  const [moveNoteId, setMoveNoteId] = useState<number | null>(null);
  const [observedSuggestion, setObservedSuggestion] = useState<ObservedPatternSuggestion | null>(null);
  const [observedBusy, setObservedBusy] = useState(false);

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

  const folderOptions = useMemo(() => {
    return [{ id: "none", name: "Без папки" }, ...folders.map((f) => ({ id: f.id, name: f.name }))];
  }, [folders]);

  function folderNameById(id?: number | null) {
    if (!id) return "Без папки";
    const match = folders.find((f) => f.id === id);
    return match?.name ?? "Без папки";
  }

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
  }, [status, query, filteredTags.join(","), folderFilter]);

  useEffect(() => {
    void (async () => {
      try {
        const list = await listFolders(props.token);
        setFolders(list);
      } catch {
        setFolders([]);
      }
    })();
  }, [props.token]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const suggestion = await getObservedPatternSuggestion(props.token);
        if (!cancelled) {
          if (suggestion?.action === "move_to_folder") setObservedSuggestion(suggestion);
          else setObservedSuggestion(null);
        }
      } catch {
        if (!cancelled) setObservedSuggestion(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [props.token]);

  useEffect(() => {
    const controller = new AbortController();
    const t = window.setTimeout(() => {
      void load(1, true, controller.signal);
    }, 300);
    return () => {
      window.clearTimeout(t);
      controller.abort();
    };
  }, [status, query, filteredTags.join(","), folderFilter, props.token]);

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
      const folderParam =
        folderFilter === "all" ? undefined : folderFilter === "none" ? 0 : folderFilter;
      const res = await listNotes(
        {
          status: status === "all" ? "all" : status,
          q: query.trim() || undefined,
          tags: filteredTags,
          folder_id: folderParam,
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
        {observedSuggestion ? (
          <Card className="p-3" data-testid="observed-pattern-banner">
            <div className="font-semibold">
              Вы {observedSuggestion.count} раз перемещали файлы {observedSuggestion.file_kind} в "{observedSuggestion.target.title}".
            </div>
            <div className="row gap-2.5 mt-2.5">
              <Button
                data-testid="observed-pattern-accept"
                onClick={async () => {
                  if (observedBusy) return;
                  setObservedBusy(true);
                  try {
                    await acceptObservedPattern(props.token, observedSuggestion.id);
                    setObservedSuggestion(null);
                  } finally {
                    setObservedBusy(false);
                  }
                }}
                disabled={observedBusy}
              >
                Создать правило
              </Button>
              <Button
                data-testid="observed-pattern-dismiss"
                variant="secondary"
                onClick={async () => {
                  if (observedBusy) return;
                  setObservedBusy(true);
                  try {
                    await dismissObservedPattern(props.token, observedSuggestion.id);
                    setObservedSuggestion(null);
                  } finally {
                    setObservedBusy(false);
                  }
                }}
                disabled={observedBusy}
              >
                Не сейчас
              </Button>
              <Button
                data-testid="observed-pattern-ignore"
                variant="ghost"
                onClick={async () => {
                  if (observedBusy) return;
                  setObservedBusy(true);
                  try {
                    await ignoreObservedPattern(props.token, observedSuggestion.id);
                    setObservedSuggestion(null);
                  } finally {
                    setObservedBusy(false);
                  }
                }}
                disabled={observedBusy}
              >
                Не предлагать
              </Button>
            </div>
          </Card>
        ) : null}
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

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={`pill text-xs px-2.5 py-1 ${folderFilter === "all" ? "pillAccent" : ""}`}
            onClick={() => setFolderFilter("all")}
          >
            Все папки
          </button>
          <button
            type="button"
            className={`pill text-xs px-2.5 py-1 ${folderFilter === "none" ? "pillAccent" : ""}`}
            onClick={() => setFolderFilter("none")}
          >
            Без папки
          </button>
          {folders.map((folder) => (
            <button
              key={folder.id}
              type="button"
              className={`pill text-xs px-2.5 py-1 ${folderFilter === folder.id ? "pillAccent" : ""}`}
              onClick={() => setFolderFilter(folder.id)}
            >
              {folder.name}
            </button>
          ))}
          <button
            type="button"
            className="pill text-xs px-2.5 py-1"
            onClick={() => setCreateFolderOpen(true)}
          >
            + Папка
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
                    <span className="text-xs text-[var(--muted2)]">
                      {labelForType(item)} · {folderNameById(item.folder_id)}
                    </span>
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
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setMoveNoteId(item.id)}
                    aria-label="Переместить в папку"
                  >
                    В папку
                  </Button>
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

        <SideSheet isOpen={createFolderOpen} onClose={() => setCreateFolderOpen(false)} title="Новая папка">
          <div className="col gap-3">
            <Input
              placeholder="Название папки"
              value={folderName}
              onChange={(e) => setFolderName(e.target.value)}
            />
            <div className="col gap-1.5">
              <div className="text-xs uppercase tracking-widest text-[var(--muted2)]">Matcher</div>
              <Select
                value={folderMatcherType}
                onChange={(e) => setFolderMatcherType(e.target.value as "domain" | "file_ext" | "mime")}
              >
                <option value="domain">Домен</option>
                <option value="file_ext">Расширение</option>
                <option value="mime">MIME</option>
              </Select>
            </div>
            <Input
              placeholder={folderMatcherType === "domain" ? "youtube.com" : folderMatcherType === "file_ext" ? ".pdf" : "application/pdf"}
              value={folderMatcherValue}
              onChange={(e) => setFolderMatcherValue(e.target.value)}
            />
            <div className="row gap-2.5 mt-2">
              <button type="button" className="pill" onClick={() => setCreateFolderOpen(false)}>
                Отмена
              </button>
              <button
                type="button"
                className="pill"
                onClick={async () => {
                  if (!folderName.trim() || !folderMatcherValue.trim()) return;
                  try {
                    await createFolder(props.token, {
                      name: folderName.trim(),
                      matcher_type: folderMatcherType,
                      matcher_value: folderMatcherValue.trim(),
                    });
                    setFolderName("");
                    setFolderMatcherValue("");
                    setCreateFolderOpen(false);
                    const next = await listFolders(props.token);
                    setFolders(next);
                  } catch (e: any) {
                    setError("Не удалось создать папку. Проверьте лимит или значения.");
                  }
                }}
              >
                Создать
              </button>
            </div>
            <div className="mt-2 text-xs text-[var(--muted2)]">
              Примеры: domain = youtube.com, file_ext = .pdf, mime = application/pdf
            </div>
          </div>
        </SideSheet>

        <SideSheet isOpen={moveNoteId !== null} onClose={() => setMoveNoteId(null)} title="Переместить в папку">
          <div className="col gap-2.5">
            {folderOptions.map((opt) => (
              <Button
                key={String(opt.id)}
                type="button"
                variant="secondary"
                size="sm"
                className="w-full h-10 justify-start"
                onClick={async () => {
                  if (!moveNoteId) return;
                  const folderId = opt.id === "none" ? null : (opt.id as number);
                  await moveNoteToFolder(props.token, moveNoteId, folderId);
                  setMoveNoteId(null);
                  await load(1, true);
                }}
              >
                {opt.name}
              </Button>
            ))}
          </div>
        </SideSheet>
      </div>
    </AppShell>
  );
}
