import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import AppShell from "../components/AppShell";
import SettingsMenu from "../components/SettingsMenu";
import { Input } from "../../ui/primitives";

type StatusFilter = "all" | "inbox" | "archived" | "deleted";

type ItemType = "video" | "audio" | "document" | "photo" | "code";

type LibraryItem = {
  id: string;
  title: string;
  time: string;
  status: StatusFilter;
  type: ItemType;
  icon: string;
};

const STATUS_OPTIONS: Array<{ value: StatusFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "inbox", label: "Inbox" },
  { value: "archived", label: "Archived" },
  { value: "deleted", label: "Deleted" },
];

const TYPE_OPTIONS: Array<{ value: ItemType; label: string }> = [
  { value: "video", label: "Video" },
  { value: "audio", label: "Audio" },
  { value: "document", label: "Document" },
  { value: "photo", label: "Photo" },
  { value: "code", label: "Code" },
];

const ITEMS: LibraryItem[] = [
  { id: "1", title: "Рабочие заметки.pdf", time: "12:40", status: "inbox", type: "document", icon: "📄" },
  { id: "2", title: "Новая запись встречи", time: "09:10", status: "inbox", type: "audio", icon: "🎧" },
  { id: "3", title: "Фото с экрана", time: "08:25", status: "inbox", type: "photo", icon: "🖼️" },
  { id: "4", title: "Ссылка на доклад", time: "19:18", status: "archived", type: "document", icon: "🔗" },
  { id: "5", title: "Конспект главы 3", time: "16:02", status: "archived", type: "document", icon: "📄" },
  { id: "6", title: "Черновик скрипта", time: "10:11", status: "deleted", type: "code", icon: "</>" },
  { id: "7", title: "Демо-видео", time: "14:33", status: "archived", type: "video", icon: "🎬" },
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

  return (
    <AppShell title="Библиотека" back backFallback="/" right={<SettingsMenu />}>
      <div className="flex flex-col gap-6">
        <Input
          id="library-search"
          name="library-search"
          placeholder="Поиск по библиотеке…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Library search"
          className="bg-white/5 text-white placeholder:text-white/40 border-white/10 shadow-none focus-visible:ring-white/20"
        />

        <div className="grid gap-6 md:grid-cols-[240px_1fr]">
          <div className="wn-surface p-4">
            <div className="wn-title">Фильтры</div>
            <div className="mt-4 flex flex-col gap-4">
              <div>
                <div className="text-xs uppercase tracking-widest text-white/40">Статус</div>
                <div className="mt-2 flex flex-col gap-2">
                  {STATUS_OPTIONS.map((opt) => (
                    <label key={opt.value} className="flex items-center gap-2 text-sm text-white/80">
                      <input
                        type="radio"
                        name="status"
                        value={opt.value}
                        checked={status === opt.value}
                        onChange={() => updateStatus(opt.value)}
                        className="accent-white"
                      />
                      {opt.label}
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs uppercase tracking-widest text-white/40">Тип</div>
                <div className="mt-2 flex flex-col gap-2">
                  {TYPE_OPTIONS.map((opt) => (
                    <label key={opt.value} className="flex items-center gap-2 text-sm text-white/80">
                      <input
                        type="checkbox"
                        checked={typeFilters[opt.value]}
                        onChange={() => toggleType(opt.value)}
                        className="accent-white"
                      />
                      {opt.label}
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs uppercase tracking-widest text-white/40">Домены</div>
                <div className="mt-2 text-sm text-white/50">Секция будет доступна позже.</div>
              </div>
            </div>
          </div>

          <div className="wn-surface p-4">
            <div className="flex items-center justify-between">
              <div className="wn-title">Результаты</div>
              <div className="wn-muted text-xs">{filteredItems.length} элементов</div>
            </div>

            <div className="mt-4 flex max-h-[70vh] flex-col gap-1 overflow-y-auto">
              {filteredItems.map((item) => (
                <div key={item.id} className="wn-row px-3 py-2">
                  <div className="flex items-center gap-3">
                    <span className="text-sm">{item.icon}</span>
                    <div className="flex flex-col">
                      <span className="text-sm font-medium">{item.title}</span>
                      <span className="text-xs text-white/40">{item.type}</span>
                    </div>
                  </div>
                  <span className="wn-muted text-xs">{item.time}</span>
                </div>
              ))}

              {!filteredItems.length ? (
                <div className="rounded-lg border border-white/10 p-4 text-sm text-white/50">
                  Ничего не найдено.
                </div>
              ) : null}
            </div>
          </div>
        </div>

      </div>
    </AppShell>
  );
}


