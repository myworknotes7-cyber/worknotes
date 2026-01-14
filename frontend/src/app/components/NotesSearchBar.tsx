import React from "react";
import { Button, Input } from "../../ui/primitives";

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
    <div className="col" style={{ gap: 10 }}>
      <div className="row" style={{ gap: 10, alignItems: "center" }}>
        <Input
          id={inputId}
          name={inputName}
          data-testid={inputTestId}
          value={v}
          onChange={(e) => props.onChange(e.target.value)}
          aria-label={props.placeholder ?? "Search"}
          placeholder={props.placeholder ?? "Поиск..."}
          disabled={disabled}
          style={{ flex: 1, height: 42 }}
        />

        {v ? (
          <Button
            type="button"
            variant="ghost"
            onClick={() => props.onChange("")}
            disabled={disabled}
            data-testid={clearTestId}
            title="Очистить"
            className="h-11 w-11 justify-center px-0"
            style={{ border: "none", boxShadow: "none" }}
          >
            ×
          </Button>
        ) : null}
      </div>
    </div>
  );
}
