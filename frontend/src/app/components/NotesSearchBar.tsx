import React from "react";

export default function NotesSearchBar(props: {
  value: string;
  onChange: (next: string) => void;
  busy?: boolean;
  placeholder?: string;
  id?: string;
  name?: string;
  inputTestId?: string;
  clearTestId?: string;
}) {
  const disabled = !!props.busy;
  const v = props.value ?? "";
  const inputId = props.id ?? "notes-search-input";
  const inputName = props.name ?? "notes-search";
  const inputTestId = props.inputTestId ?? "notes-search-input";
  const clearTestId = props.clearTestId ?? "notes-search-clear";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
        <input
          id={inputId}
          name={inputName}
          data-testid={inputTestId}
          value={v}
          onChange={(e) => props.onChange(e.target.value)}
          aria-label={props.placeholder ?? "Search"}
          placeholder={props.placeholder ?? "Поиск..."}
          disabled={disabled}
          style={{
            flex: 1,
            height: 42,
            borderRadius: 12,
            border: "1px solid #ddd",
            padding: "0 12px",
            outline: "none",
          }}
        />
        {v ? (
          <button
            type="button"
            onClick={() => props.onChange("")}
            disabled={disabled}
            data-testid={clearTestId}
            title="Очистить"
            style={{
              width: 44,
              height: 42,
              borderRadius: 12,
              border: "1px solid #ddd",
              background: "white",
              cursor: disabled ? "default" : "pointer",
            }}
          >
            ×
          </button>
        ) : null}
      </div>
    </div>
  );
}
