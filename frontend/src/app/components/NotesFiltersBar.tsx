import React, { useEffect, useMemo, useState } from "react";

export type NotesFiltersDraft = {
  q: string;
  tags_csv: string;
  domains_csv: string;
  created_from: string; // YYYY-MM-DD
  created_to: string;   // YYYY-MM-DD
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
      { value: "inbox" as const, label: "Inbox" },
      { value: "archived" as const, label: "Archive" },
      { value: "deleted" as const, label: "Deleted" },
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
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: compact ? 8 : 10,
        padding: compact ? 10 : 12,
        borderRadius: 12,
        background: "rgba(255,255,255,0.04)",
        border: "1px solid rgba(255,255,255,0.08)",
      }}
    >
      {/* Row 1: Search + status + pinned */}
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <input
          value={props.value.q}
          onChange={(e) => setValue({ q: e.target.value })}
          placeholder="Search (q)…"
          disabled={disabled}
          style={{
            flex: "1 1 260px",
            minWidth: 220,
            padding: "10px 12px",
            borderRadius: 10,
            border: "1px solid rgba(255,255,255,0.12)",
            background: "rgba(0,0,0,0.15)",
            color: "inherit",
          }}
        />

        {props.onStatusChange && (
          <select
            value={props.status ?? "inbox"}
            onChange={(e) => props.onStatusChange?.(e.target.value as any)}
            disabled={disabled}
            style={{
              flex: "0 0 160px",
              padding: "10px 12px",
              borderRadius: 10,
              border: "1px solid rgba(255,255,255,0.12)",
              background: "rgba(0,0,0,0.15)",
              color: "inherit",
            }}
          >
            {statusOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        )}

        <select
          value={props.value.pinned}
          onChange={(e) => setValue({ pinned: e.target.value as any })}
          disabled={disabled}
          style={{
            flex: "0 0 160px",
            padding: "10px 12px",
            borderRadius: 10,
            border: "1px solid rgba(255,255,255,0.12)",
            background: "rgba(0,0,0,0.15)",
            color: "inherit",
          }}
        >
          <option value="">Pinned: any</option>
          <option value="true">Pinned: true</option>
          <option value="false">Pinned: false</option>
        </select>
      </div>

      {/* Row 2: tags/domains */}
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <input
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
          placeholder="Tags (comma-separated)…"
          disabled={disabled}
          style={{
            flex: "1 1 260px",
            minWidth: 220,
            padding: "10px 12px",
            borderRadius: 10,
            border: "1px solid rgba(255,255,255,0.12)",
            background: "rgba(0,0,0,0.15)",
            color: "inherit",
          }}
        />

        <input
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
          placeholder="Domains (comma-separated)…"
          disabled={disabled}
          style={{
            flex: "1 1 260px",
            minWidth: 220,
            padding: "10px 12px",
            borderRadius: 10,
            border: "1px solid rgba(255,255,255,0.12)",
            background: "rgba(0,0,0,0.15)",
            color: "inherit",
          }}
        />
      </div>

      {/* Row 3: date range + actions */}
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <span style={{ opacity: 0.8 }}>From</span>
            <input
              type="date"
              value={props.value.created_from}
              onChange={(e) => setValue({ created_from: e.target.value })}
              disabled={disabled}
              style={{
                padding: "8px 10px",
                borderRadius: 10,
                border: "1px solid rgba(255,255,255,0.12)",
                background: "rgba(0,0,0,0.15)",
                color: "inherit",
              }}
            />
          </label>

          <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <span style={{ opacity: 0.8 }}>To</span>
            <input
              type="date"
              value={props.value.created_to}
              onChange={(e) => setValue({ created_to: e.target.value })}
              disabled={disabled}
              style={{
                padding: "8px 10px",
                borderRadius: 10,
                border: "1px solid rgba(255,255,255,0.12)",
                background: "rgba(0,0,0,0.15)",
                color: "inherit",
              }}
            />
          </label>
        </div>

        <div style={{ marginLeft: "auto", display: "flex", gap: 10 }}>
          <button
            onClick={props.onReset}
            disabled={disabled}
            style={{
              padding: "10px 12px",
              borderRadius: 10,
              border: "1px solid rgba(255,255,255,0.12)",
              background: "transparent",
              color: "inherit",
              cursor: disabled ? "not-allowed" : "pointer",
              opacity: disabled ? 0.6 : 1,
            }}
          >
            Reset
          </button>

          <button
            onClick={props.onApply}
            disabled={disabled}
            style={{
              padding: "10px 14px",
              borderRadius: 10,
              border: "1px solid rgba(255,255,255,0.12)",
              background: "rgba(255,255,255,0.12)",
              color: "inherit",
              cursor: disabled ? "not-allowed" : "pointer",
              opacity: disabled ? 0.6 : 1,
              fontWeight: 600,
            }}
          >
            Apply
          </button>
        </div>
      </div>
    </div>
  );
}
