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

  return (
    <Card style={{ padding: compact ? 10 : 12 }}>
      <div className="col" style={{ gap: compact ? 8 : 10 }}>
        {/* Row 1: Search + status + pinned */}
        <div className="row" style={{ gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <Input
            value={props.value.q}
            onChange={(e) => setValue({ q: e.target.value })}
            placeholder="Поиск (q)…"
            disabled={disabled}
            style={{ flex: "1 1 260px", minWidth: 220 }}
          />

          {props.onStatusChange ? (
            <select
              className="input"
              value={props.status ?? "inbox"}
              onChange={(e) => props.onStatusChange?.(e.target.value as any)}
              disabled={disabled}
              style={{ flex: "0 0 160px" }}
            >
              {statusOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          ) : null}

          <select
            className="input"
            value={props.value.pinned}
            onChange={(e) => setValue({ pinned: e.target.value as any })}
            disabled={disabled}
            style={{ flex: "0 0 160px" }}
          >
            <option value="">Закреплено: любое</option>
            <option value="true">Закреплено: да</option>
            <option value="false">Закреплено: нет</option>
          </select>
        </div>

        {/* Row 2: tags/domains */}
        <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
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
            style={{ flex: "1 1 260px", minWidth: 220 }}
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
            style={{ flex: "1 1 260px", minWidth: 220 }}
          />
        </div>

        {/* Row 3: date range + actions */}
        <div className="row" style={{ gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <span className="small muted">С</span>
            <Input
              type="date"
              value={props.value.created_from}
              onChange={(e) => setValue({ created_from: e.target.value })}
              disabled={disabled}
              style={{ width: 160 }}
            />
          </label>

          <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <span className="small muted">По</span>
            <Input
              type="date"
              value={props.value.created_to}
              onChange={(e) => setValue({ created_to: e.target.value })}
              disabled={disabled}
              style={{ width: 160 }}
            />
          </label>

          <div style={{ marginLeft: "auto", display: "flex", gap: 10 }}>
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
