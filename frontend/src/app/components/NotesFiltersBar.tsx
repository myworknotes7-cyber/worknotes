import React, { useEffect, useMemo, useState } from "react";
import { Button, Card, Input } from "../../ui/primitives";

export type NotesFiltersDraft = {
  q: string;
  tags_csv: string;
  domains_csv: string;
  created_from: string; // YYYY-MM-DD
  created_to: string; // YYYY-MM-DD
  pinned: "" | "true" | "false";
};

export function normalizeCsv(input: string): string {
  return input
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .join(",");
}

export function parseCsv(input: string): string[] {
  return input
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export default function NotesFiltersBar(props: {
  value: NotesFiltersDraft;
  onChange: (next: NotesFiltersDraft) => void;

  // Optional status selector (used on Box screen)
  status?: "inbox" | "archived" | "deleted";
  onStatusChange?: (next: "inbox" | "archived" | "deleted") => void;

  onApply: () => void;
  onReset: () => void;

  busy?: boolean;
  compact?: boolean;
}) {
  const disabled = !!props.busy;

  const statusOptions = useMemo(
    () => [
      { value: "inbox" as const, label: "Входящие" },
      { value: "archived" as const, label: "Архив" },
      { value: "deleted" as const, label: "Удалено" },
    ],
    []
  );

  // Normalize CSV lazily (avoid aggressive auto-format while typing)
  const [touched, setTouched] = useState<{ tags?: boolean; domains?: boolean }>({});

  useEffect(() => {
    // When external value changes (e.g., URL sync), reset "touched" so normalize-on-blur stays sane.
    setTouched({});
  }, [
    props.value.q,
    props.value.tags_csv,
    props.value.domains_csv,
    props.value.created_from,
    props.value.created_to,
    props.value.pinned,
  ]);

  function setValue(patch: Partial<NotesFiltersDraft>) {
    props.onChange({ ...props.value, ...patch });
  }

  const compact = !!props.compact;
  const cardClass = compact ? "p-[10px]" : "p-[12px]";
  const colGap = compact ? "gap-2" : "gap-2.5";

  return (
    <Card className={cardClass}>
      <div className={`col ${colGap}`.trim()}>
        {/* Row 1: Search + status + pinned */}
        <div className="row gap-2.5 flex-wrap items-center">
          <Input
            value={props.value.q}
            onChange={(e) => setValue({ q: e.target.value })}
            placeholder="Поиск (q)…"
            disabled={disabled}
            className="flex-1 min-w-[220px] basis-[260px]"
          />

          {props.onStatusChange ? (
            <select
              className="input flex-none basis-[160px]"
              value={props.status ?? "inbox"}
              onChange={(e) => props.onStatusChange?.(e.target.value as any)}
              disabled={disabled}
            >
              {statusOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          ) : null}

          <select
            className="input flex-none basis-[160px]"
            value={props.value.pinned}
            onChange={(e) => setValue({ pinned: e.target.value as any })}
            disabled={disabled}
          >
            <option value="">Закреплено: любое</option>
            <option value="true">Закреплено: да</option>
            <option value="false">Закреплено: нет</option>
          </select>
        </div>

        {/* Row 2: tags/domains */}
        <div className="row gap-2.5 flex-wrap">
          <Input
            value={props.value.tags_csv}
            onChange={(e) => {
              setTouched((t) => ({ ...t, tags: true }));
              setValue({ tags_csv: e.target.value });
            }}
            onBlur={() => {
              if (!touched.tags) return;
              setValue({ tags_csv: normalizeCsv(props.value.tags_csv) });
              setTouched((t) => ({ ...t, tags: false }));
            }}
            placeholder="Теги (через запятую)…"
            disabled={disabled}
            className="flex-1 min-w-[220px] basis-[260px]"
          />

          <Input
            value={props.value.domains_csv}
            onChange={(e) => {
              setTouched((t) => ({ ...t, domains: true }));
              setValue({ domains_csv: e.target.value });
            }}
            onBlur={() => {
              if (!touched.domains) return;
              setValue({ domains_csv: normalizeCsv(props.value.domains_csv) });
              setTouched((t) => ({ ...t, domains: false }));
            }}
            placeholder="Домены (через запятую)…"
            disabled={disabled}
            className="flex-1 min-w-[220px] basis-[260px]"
          />
        </div>

        {/* Row 3: date range + actions */}
        <div className="row gap-2.5 flex-wrap items-center">
          <label className="flex items-center gap-2">
            <span className="small muted">С</span>
            <Input
              type="date"
              value={props.value.created_from}
              onChange={(e) => setValue({ created_from: e.target.value })}
              disabled={disabled}
              className="w-40"
            />
          </label>

          <label className="flex items-center gap-2">
            <span className="small muted">По</span>
            <Input
              type="date"
              value={props.value.created_to}
              onChange={(e) => setValue({ created_to: e.target.value })}
              disabled={disabled}
              className="w-40"
            />
          </label>

          <div className="ml-auto flex gap-2.5">
            <Button variant="secondary" onClick={props.onReset} disabled={disabled} type="button">
              Сбросить
            </Button>
            <Button variant="primary" onClick={props.onApply} disabled={disabled} type="button">
              Применить
            </Button>
          </div>
        </div>
      </div>
    </Card>
  );
}
