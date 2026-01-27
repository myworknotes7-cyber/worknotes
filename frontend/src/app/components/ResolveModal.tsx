import { useEffect } from "react";
import { Button } from "../../ui/primitives";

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
  mode: "single" | "bulk";
  noteId: number | null;
  targetIds: number[];
  domains: string[];
  domainsStatus: "idle" | "loading" | "error" | "ready";
  domainsError?: string | null;
  rules: ResolveRule[];
  primaryDomain?: string | null;
  previewTitle?: string;
  previewSubtitle?: string;
  domainsMessage?: string | null;
  choice: ResolveChoice;
  busy: boolean;
  error: string | null;
  applyDisabledReason: string | null;
  topAligned?: boolean;
  onRetryDomains?: () => void;
  onClose: () => void;
  onApply: () => void;
  onChange: (patch: Partial<ResolveChoice>) => void;
};

function formatDomainOption(primaryDomain: string | null | undefined, domain: string): string {
  const label = domain === "unsorted" ? "Входящее" : domain;
  if (primaryDomain && primaryDomain === domain) return `${label} (основной)`;
  return label;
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
  useEffect(() => {
    if (!props.open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") props.onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [props.open, props.onClose]);

  if (!props.open) return null;

  const isBulk = props.mode === "bulk";
  const targetCount = props.targetIds.length;
  const shownIds = props.targetIds.slice(0, 5);
  const extraCount = Math.max(0, targetCount - shownIds.length);
  const bulkList = shownIds.map((id) => `#${id}`).join(", ") + (extraCount ? ` и еще ${extraCount}` : "");
  const domainsReady = props.domainsStatus === "ready";
  const domainsMessage = domainsReady && !props.domains.length ? props.domainsMessage : null;
  const applyDisabled = props.busy || !domainsReady || !props.domains.length || !props.choice.domain;
  const rulesDisabled = isBulk || props.busy || !domainsReady;
  const disabledMessage = props.applyDisabledReason && props.applyDisabledReason !== domainsMessage
    ? props.applyDisabledReason
    : null;

  const backdropClass = props.topAligned
    ? "fixed inset-0 z-[60] flex items-start justify-center bg-black/25 backdrop-blur-[10px] pt-[calc(env(safe-area-inset-top,0px)+12px)]"
    : "fixed inset-0 z-[60] flex items-end justify-center bg-black/25 backdrop-blur-[10px]";

  return (
    <div className={backdropClass} onClick={props.onClose} role="dialog" aria-modal="true" data-testid="resolve-modal">
      <div
        className="w-full max-w-[560px] rounded-t-[18px] border border-[var(--border)] bg-[var(--surface)] p-[14px] pb-[calc(14px+env(safe-area-inset-bottom))] shadow-[var(--shadow)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ fontWeight: 800, marginBottom: 10 }} data-testid="resolve-target-title">
          {isBulk ? `Разрулить выбранные (${targetCount})` : `Разрулить${props.noteId ? ` #${props.noteId}` : ""}`}
        </div>

        {isBulk ? (
          <div className="small" style={{ marginBottom: 10 }} data-testid="resolve-bulk-ids">
            {bulkList}
          </div>
        ) : (
          <div className="flex flex-col gap-1.5 pb-2.5" data-testid="resolve-preview">
            <div className="text-xs text-[var(--muted)]">Что это</div>
            <div className="font-semibold">{props.previewTitle || (props.noteId ? `#${props.noteId}` : "")}</div>
            {props.previewSubtitle ? <div className="text-xs text-[var(--muted)]">{props.previewSubtitle}</div> : null}
          </div>
        )}

        <div className="flex flex-col gap-2.5">
          <label htmlFor="resolve-domain" className="text-xs text-[var(--muted)]">
            Основной домен
          </label>
          <select
            id="resolve-domain"
            className="h-11 w-full rounded-xl border border-[var(--control-border)] bg-[var(--control-bg)] px-3 text-sm text-[var(--control-text)] shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--control-border-focus)] disabled:cursor-not-allowed disabled:bg-[var(--control-disabled-bg)] disabled:text-[var(--control-disabled-text)]"
            data-testid="resolve-domain-select"
            value={props.choice.domain}
            onChange={(e) => props.onChange({ domain: e.target.value })}
            disabled={props.busy || !domainsReady || !props.domains.length}
          >
            {props.domains.length ? (
              <>
                <option value="" disabled>
                  Выберите домен
                </option>
                {props.domains.map((domain) => (
                  <option key={domain} value={domain}>
                    {formatDomainOption(props.primaryDomain, domain)}
                  </option>
                ))}
              </>
            ) : (
              <option value="" data-testid="resolve-option-none">—</option>
            )}
          </select>

          <label htmlFor="resolve-rule" className="mt-0.5 text-xs text-[var(--muted)]">
            Правило
          </label>
          <select
            id="resolve-rule"
            className="h-11 w-full rounded-xl border border-[var(--control-border)] bg-[var(--control-bg)] px-3 text-sm text-[var(--control-text)] shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--control-border-focus)] disabled:cursor-not-allowed disabled:bg-[var(--control-disabled-bg)] disabled:text-[var(--control-disabled-text)]"
            data-testid="resolve-rule-select"
            value={props.choice.ruleId}
            onChange={(e) => props.onChange({ ruleId: e.target.value })}
            disabled={rulesDisabled}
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

          <label className="flex items-center gap-2 text-xs text-[var(--muted)]">
            <input
              type="checkbox"
              data-testid="resolve-apply-system-tags"
              checked={props.choice.applySystemTags}
              onChange={(e) => props.onChange({ applySystemTags: e.target.checked })}
              disabled={props.busy}
            />
            Применять системные теги
          </label>
        </div>

        {props.error ? (
          <div className="mt-2.5 text-xs text-[#b00]">
            {props.error}
          </div>
        ) : null}
        {props.domainsStatus === "loading" ? (
          <div className="mt-2.5 text-xs text-[var(--muted)]">
            Загрузка доменов...
          </div>
        ) : null}
        {props.domainsStatus === "error" ? (
          <div className="mt-2.5 flex items-center gap-2.5">
            <div className="text-xs text-[#b00]">
              {props.domainsError ?? "Не удалось загрузить домены. Повторить?"}
            </div>
            {props.onRetryDomains ? (
              <Button variant="secondary" onClick={props.onRetryDomains}>
                Повторить
              </Button>
            ) : null}
          </div>
        ) : null}
        {domainsMessage ? (
          <div className="mt-2.5 text-xs text-[#b85b00]" data-testid="resolve-domains-empty">
            {domainsMessage}
          </div>
        ) : null}
        {disabledMessage ? (
          <div className="mt-2.5 text-xs text-[#b00]">
            {disabledMessage}
          </div>
        ) : null}

        <div className="mt-3.5 flex gap-2.5">
          <Button style={{ flex: 1 }} data-testid="resolve-cancel-button" onClick={props.onClose} disabled={props.busy}>
            Отмена
          </Button>
          <Button variant="primary" style={{ flex: 1 }} data-testid="resolve-apply-button" onClick={props.onApply} disabled={applyDisabled}>
            {props.busy ? "Применяю..." : "Применить выбор"}
          </Button>
        </div>
      </div>
    </div>
  );
}
