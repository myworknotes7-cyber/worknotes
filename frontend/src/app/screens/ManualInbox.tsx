import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import AppShell from "../components/AppShell";
import ResolveModal, { ResolveChoice, ResolveRule } from "../components/ResolveModal";
import { ignoreAutoSort, previewAutoSort, resolveAutoSortApply } from "../api/inbox";
import { Button, Card, Input } from "../../ui/primitives";
import { EmptyState, ErrorState, LoadingCard } from "../../ui/feedback";
import ToastUndo from "../components/ToastUndo";

type PreviewItemRule = {
  rule_id?: number | null;
  name?: string | null;
  domain?: string | null;
};

type PreviewItem = {
  note_id?: number | null;
  detected_urls?: string[] | null;
  primary_domain?: string | null;
  candidates_domains?: string[] | null;
  candidate_rules?: ResolveRule[];
  selected_rule_id?: string | number | null;
  matched_rule?: PreviewItemRule | null;
  tags_to_add?: string[];
  confidence?: number;
  conflict_reason?: "MULTI_DOMAIN" | "MULTI_RULE" | "CONFLICT_TAGS" | null;
  explanations?: string[];
  needs_review?: boolean;
  reason?: string;
  ignored?: boolean;
};

type GroupKey = "no_rule" | "conflict" | "needs_review";

const GROUPS: Array<{ key: GroupKey; label: string }> = [
  { key: "no_rule", label: "Без правила" },
  { key: "conflict", label: "Конфликт" },
  { key: "needs_review", label: "Нужна проверка" },
];

function classifyItem(item: PreviewItem): GroupKey | null {
  const noRule = item.matched_rule?.rule_id == null && item.selected_rule_id == null;
  if (noRule) return "no_rule";
  if (item.conflict_reason != null) return "conflict";
  if (item.needs_review === true) return "needs_review";
  return null;
}

function isManualCandidate(item: PreviewItem): boolean {
  return classifyItem(item) !== null;
}

function matchQuery(item: PreviewItem, query: string): boolean {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return true;
  const id = item.note_id != null ? String(item.note_id) : "";
  const domain = item.primary_domain ?? "";
  const urls = (item.detected_urls ?? []).join(" ");
  const tags = (item.tags_to_add ?? []).join(" ");
  const ruleName = item.matched_rule?.name ?? "";
  const extra = [item.reason ?? "", ...(item.explanations ?? [])].join(" ");
  const haystack = [id, domain, urls, tags, ruleName, extra].join(" ").toLowerCase();
  return haystack.includes(normalized);
}

export default function ManualInbox({ token }: { token: string }) {
  const nav = useNavigate();
  const [previewItems, setPreviewItems] = useState<PreviewItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showIgnored, setShowIgnored] = useState(false);
  const [search, setSearch] = useState("");
  const [resolveOpen, setResolveOpen] = useState(false);
  const [resolveItem, setResolveItem] = useState<PreviewItem | null>(null);
  const [resolveChoice, setResolveChoice] = useState<ResolveChoice>({
    domain: "",
    ruleId: "",
    applySystemTags: true,
  });
  const [resolveError, setResolveError] = useState<string | null>(null);
  const [resolveLoading, setResolveLoading] = useState(false);
  const [ignoreBusyId, setIgnoreBusyId] = useState<number | null>(null);
  const [toastOpen, setToastOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState("");

  async function loadPreview() {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await previewAutoSort(token, { include_tagged: false, include_ignored: showIgnored });
      setPreviewItems((res?.items ?? []) as PreviewItem[]);
    } catch (e: any) {
      setError(e?.message ?? "Не удалось загрузить ручную очередь");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadPreview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, showIgnored]);

  function candidateDomains(item: PreviewItem): string[] {
    const domains = item.candidates_domains ?? [];
    const primary = item.primary_domain ?? "";
    const combined = primary && !domains.includes(primary) ? [primary, ...domains] : domains;
    return combined.filter((d): d is string => !!d);
  }

  function rulesForDomain(item: PreviewItem, domain: string): ResolveRule[] {
    const rules = item.candidate_rules ?? [];
    if (!domain) return rules;
    return rules.filter((rule) => {
      const matchDomain = (rule.match_domain ?? "").trim();
      return !matchDomain || matchDomain === domain;
    });
  }

  function defaultResolveChoice(item: PreviewItem): ResolveChoice {
    const domains = candidateDomains(item);
    const domain = domains[0] ?? "";
    let ruleId = "";
    const selectedRuleId = item.selected_rule_id;
    if (selectedRuleId != null) {
      const available = rulesForDomain(item, domain);
      const selectedId = String(selectedRuleId);
      if (available.some((rule) => String(rule.rule_id ?? "") === selectedId)) {
        ruleId = selectedId;
      }
    }
    return { domain, ruleId, applySystemTags: true };
  }

  function openResolve(item: PreviewItem) {
    setResolveItem(item);
    setResolveChoice(defaultResolveChoice(item));
    setResolveError(null);
    setResolveLoading(false);
    setResolveOpen(true);
  }

  function closeResolve() {
    setResolveOpen(false);
    setResolveItem(null);
    setResolveError(null);
    setResolveLoading(false);
  }

  function updateResolveChoice(patch: Partial<ResolveChoice>) {
    setResolveChoice((prev) => {
      const next = { ...prev, ...patch };
      if (patch.domain !== undefined && resolveItem) {
        const available = rulesForDomain(resolveItem, patch.domain);
        const hasRule = available.some((rule) => String(rule.rule_id ?? "") === next.ruleId);
        if (!hasRule) next.ruleId = "";
      }
      return next;
    });
  }

  const resolveDomains = resolveItem ? candidateDomains(resolveItem) : [];
  const resolveRules = resolveItem ? rulesForDomain(resolveItem, resolveChoice.domain) : [];
  const resolveNoteId = resolveItem?.note_id ?? null;

  let resolveDisabledReason: string | null = null;
  if (resolveOpen && resolveItem) {
    if (!resolveNoteId) {
      resolveDisabledReason = "Невозможно разрулить: нет идентификатора заметки.";
    } else if (!resolveDomains.length) {
      resolveDisabledReason = "Невозможно разрулить: сервер не вернул список доменов. Обновите предпросмотр.";
    } else if (!resolveChoice.domain) {
      resolveDisabledReason = "Выберите домен.";
    } else if (resolveItem.conflict_reason === "MULTI_RULE" && !(resolveItem.candidate_rules ?? []).length) {
      resolveDisabledReason = "Невозможно разрулить: сервер не вернул список правил. Обновите предпросмотр.";
    }
  }

  async function onResolveApply() {
    if (!token || resolveLoading || !resolveItem) return;
    const noteId = resolveItem.note_id ?? 0;
    if (!noteId || resolveDisabledReason) return;

    setResolveLoading(true);
    setResolveError(null);
    try {
      const res = await resolveAutoSortApply(token, {
        note_id: noteId,
        chosen_domain: resolveChoice.domain,
        chosen_rule_id: resolveChoice.ruleId ? resolveChoice.ruleId : null,
        apply_system_tags: resolveChoice.applySystemTags,
      });
      const addedCount = res.added_tags?.length ?? 0;
      setToastMsg(`Добавлено ${addedCount} тегов`);
      setToastOpen(true);
      closeResolve();
      await loadPreview();
    } catch (e: any) {
      const msg = e?.detail || e?.message || "Не удалось применить выбор";
      setResolveError(msg);
      setToastMsg(msg);
      setToastOpen(true);
    } finally {
      setResolveLoading(false);
    }
  }

  async function onIgnore(item: PreviewItem, ignored: boolean) {
    if (!token || ignoreBusyId) return;
    const noteId = item.note_id ?? 0;
    if (!noteId) return;

    setIgnoreBusyId(noteId);
    try {
      await ignoreAutoSort(token, { note_id: noteId, ignored });
      await loadPreview();
    } catch (e: any) {
      const msg = e?.message ?? "Не удалось обновить статус пропуска";
      setToastMsg(msg);
      setToastOpen(true);
    } finally {
      setIgnoreBusyId(null);
    }
  }

  const manualItems = useMemo(() => previewItems.filter(isManualCandidate), [previewItems]);
  const filteredItems = useMemo(
    () => manualItems.filter((item) => matchQuery(item, search)),
    [manualItems, search]
  );

  const grouped = useMemo(() => {
    const buckets: Record<GroupKey, PreviewItem[]> = {
      no_rule: [],
      conflict: [],
      needs_review: [],
    };
    for (const item of filteredItems) {
      const key = classifyItem(item);
      if (key) buckets[key].push(item);
    }
    return GROUPS.map((group) => ({
      key: group.key,
      label: group.label,
      items: buckets[group.key],
    })).filter((group) => group.items.length);
  }, [filteredItems]);

  return (
    <AppShell
      title="Ручной разбор"
      right={
        <div className="row" style={{ gap: 8 }}>
          <Button variant="secondary" onClick={() => void loadPreview()} disabled={loading}>
            Обновить
          </Button>
          <Button
            variant="ghost"
            onClick={() => nav("/")}
            aria-label="Close"
            className="h-9 w-10 justify-center px-0"
            style={{ border: "none", boxShadow: "none" }}
          >
            ✕
          </Button>
        </div>
      }
      back
      backFallback="/"
    >
      <div className="col">
        <div className="row" style={{ gap: 10, alignItems: "center" }}>
          <Input
            data-testid="manual-search"
            placeholder="Поиск в ручной очереди"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <label className="small" style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input type="checkbox" checked={showIgnored} onChange={(e) => setShowIgnored(e.target.checked)} />
            Показывать пропущенные
          </label>
        </div>

        {loading ? <LoadingCard message="Загрузка ручной очереди..." /> : null}
        {!loading && error ? (
          <ErrorState title="Не удалось загрузить" message={error} actionLabel="Повторить" onAction={() => void loadPreview()} />
        ) : null}

        {!loading && !error && filteredItems.length === 0 ? (
          <EmptyState title="Очередь пуста" hint={search ? "Нет совпадений по запросу." : "Нет задач для ручной обработки."} />
        ) : null}

        <div className="col" style={{ marginTop: 12 }}>
          {grouped.map((group) => (
            <Card key={group.key} className="p-3" data-testid={`manual-group-${group.key}`}>
              <div style={{ fontWeight: 700 }}>{group.label}</div>

              <div className="col" style={{ marginTop: 10 }}>
                {group.items.map((item) => {
                  const noteId = item.note_id ?? 0;
                  const tags = item.tags_to_add?.length ? item.tags_to_add.join(" ") : "-";
                  const url = item.detected_urls?.[0] ?? "";
                  const confidenceValue = typeof item.confidence === "number" ? item.confidence.toFixed(2) : null;
                  const conflictReason = item.conflict_reason;
                  const explanations = item.explanations ?? [];
                  const showDiagnostics = Boolean(confidenceValue || conflictReason || explanations.length);
                  const isIgnored = !!item.ignored;
                  const ignoreBusy = ignoreBusyId === noteId;
                  const canIgnore = !!noteId && !ignoreBusyId;

                  return (
                    <div key={noteId} className="row" style={{ gap: 10, alignItems: "flex-start" }} data-testid={`manual-item-${noteId}`}>
                      <div style={{ flex: 1 }}>
                        <div>
                          <b>#{noteId}</b> {item.primary_domain ? `· ${item.primary_domain}` : ""}
                        </div>
                        <div className="small muted" style={{ marginTop: 4 }}>Теги: {tags}</div>
                        {url ? <div className="small muted" style={{ marginTop: 4, wordBreak: "break-all" }}>{url}</div> : null}

                        {item.needs_review ? (
                          <div className="small" style={{ marginTop: 6, color: "#b85b00" }}>Нужна проверка</div>
                        ) : null}
                        {isIgnored ? (
                          <div className="small muted" style={{ marginTop: 6 }}>пропущено</div>
                        ) : null}

                        <div className="row" style={{ marginTop: 8, gap: 8, flexWrap: "wrap" }}>
                          <Button data-testid={`manual-resolve-${noteId}`} onClick={() => openResolve(item)} disabled={!noteId}>
                            Разрулить
                          </Button>
                          <Button
                            variant="secondary"
                            data-testid={`manual-ignore-${noteId}`}
                            onClick={() => void onIgnore(item, !isIgnored)}
                            disabled={!canIgnore || ignoreBusy}
                          >
                            {isIgnored ? "Вернуть" : "Пропустить"}
                          </Button>
                        </div>

                        {showDiagnostics ? (
                          <div className="small muted" style={{ marginTop: 8 }}>
                            {confidenceValue ? <div>confidence: {confidenceValue}</div> : null}
                            {conflictReason ? <div>reason: {conflictReason}</div> : null}
                            {explanations.length ? <div>explanations: {explanations.join("; ")}</div> : null}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          ))}
        </div>
      </div>

      <ResolveModal
        open={resolveOpen}
        noteId={resolveNoteId}
        domains={resolveDomains}
        rules={resolveRules}
        primaryDomain={resolveItem?.primary_domain}
        choice={resolveChoice}
        busy={resolveLoading}
        error={resolveError}
        applyDisabledReason={resolveDisabledReason}
        onClose={closeResolve}
        onApply={onResolveApply}
        onChange={updateResolveChoice}
      />

      <ToastUndo
        open={toastOpen}
        message={toastMsg}
        onClose={() => setToastOpen(false)}
        undoLabel="Undo"
        disableUndo
      />
    </AppShell>
  );
}
