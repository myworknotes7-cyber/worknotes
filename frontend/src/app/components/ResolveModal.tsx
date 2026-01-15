import { Button, Input } from "../../ui/primitives";

export type ResolveRule = {
  rule_id?: string | number | null;
  title?: string | null;
  match_domain?: string | null;
  tags?: string[];
};

export type ResolveChoice = {
  domain: string;
  ruleId: string;
  applySystemTags: boolean;
};

type Props = {
  open: boolean;
  noteId: number | null;
  domains: string[];
  rules: ResolveRule[];
  primaryDomain?: string | null;
  choice: ResolveChoice;
  busy: boolean;
  error: string | null;
  applyDisabledReason: string | null;
  topAligned?: boolean;
  onClose: () => void;
  onApply: () => void;
  onChange: (patch: Partial<ResolveChoice>) => void;
};

function formatDomainOption(primaryDomain: string | null | undefined, domain: string): string {
  if (primaryDomain && primaryDomain === domain) return `${domain} (основной)`;
  return domain;
}

function formatRuleLabel(rule: ResolveRule): string {
  const ruleId = rule.rule_id != null ? String(rule.rule_id) : "";
  const title = (rule.title ?? "").trim();
  const tags = (rule.tags ?? []).filter(Boolean).join(" ");
  const parts: string[] = [];
  if (ruleId) parts.push(`Правило ${ruleId}`);
  if (title) parts.push(title);
  if (tags) parts.push(`теги: ${tags}`);
  if (!parts.length) return "Правило";
  return parts.join(" — ");
}

export default function ResolveModal(props: Props) {
  if (!props.open) return null;

  const applyDisabled = props.busy || !!props.applyDisabledReason;

  const backdropClass = props.topAligned ? "sheetBackdrop sheetBackdropTop" : "sheetBackdrop";

  return (
    <div className={backdropClass} onClick={props.onClose} role="dialog" aria-modal="true">
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div style={{ fontWeight: 800, marginBottom: 10 }}>
          Разрулить{props.noteId ? ` #${props.noteId}` : ""}
        </div>

        <div className="col" style={{ gap: 10 }}>
          <label htmlFor="resolve-domain" className="small">
            Основной домен
          </label>
          <select
            id="resolve-domain"
            className="input"
            data-testid="resolve-domain"
            value={props.choice.domain}
            onChange={(e) => props.onChange({ domain: e.target.value })}
            disabled={props.busy || !props.domains.length}
          >
            {props.domains.length ? (
              props.domains.map((domain) => (
                <option key={domain} value={domain}>
                  {formatDomainOption(props.primaryDomain, domain)}
                </option>
              ))
            ) : (
              <option value="" data-testid="resolve-option-none">—</option>
            )}
          </select>

          <label htmlFor="resolve-rule" className="small" style={{ marginTop: 2 }}>
            Правило
          </label>
          <select
            id="resolve-rule"
            className="input"
            data-testid="resolve-rule"
            value={props.choice.ruleId}
            onChange={(e) => props.onChange({ ruleId: e.target.value })}
            disabled={props.busy || !props.domains.length}
          >
            <option value="" data-testid="resolve-option-none">Без правила (только системные)</option>
            {props.rules.map((rule) => {
              const value = String(rule.rule_id ?? "");
              return (
                <option key={`${value}-${rule.match_domain ?? ""}`} value={value} data-testid={`resolve-option-${value}`}>
                  {formatRuleLabel(rule)}
                </option>
              );
            })}
          </select>

          <label style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 4 }}>
            <input
              type="checkbox"
              checked={props.choice.applySystemTags}
              onChange={(e) => props.onChange({ applySystemTags: e.target.checked })}
              disabled={props.busy}
            />
            <span>Применять системные теги</span>
          </label>
        </div>

        {props.error ? (
          <div className="small" style={{ color: "#b00", marginTop: 10 }}>
            {props.error}
          </div>
        ) : null}
        {props.applyDisabledReason ? (
          <div className="small" style={{ color: "#b00", marginTop: 10 }}>
            {props.applyDisabledReason}
          </div>
        ) : null}

        <div className="row" style={{ marginTop: 14 }}>
          <Button style={{ flex: 1 }} data-testid="resolve-cancel" onClick={props.onClose} disabled={props.busy}>
            Отмена
          </Button>
          <Button variant="primary" style={{ flex: 1 }} data-testid="resolve-apply" onClick={props.onApply} disabled={applyDisabled}>
            {props.busy ? "Применяю..." : "Применить выбор"}
          </Button>
        </div>
      </div>
    </div>
  );
}
