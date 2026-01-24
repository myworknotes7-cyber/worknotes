import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import AppShell from "../components/AppShell";
import ResolveModal, { ResolveChoice, ResolveRule } from "../components/ResolveModal";
import { ignoreAutoSort, previewAutoSort, resolveAutoSortApply } from "../api/inbox";
import { DomainRule, listDomains, listDomainRules } from "../api/domains";
import { Button, Card, Input } from "../../ui/primitives";
import { EmptyState, ErrorState, LoadingCard } from "../../ui/feedback";
import ToastUndo from "../components/ToastUndo";

type PreviewItemRule = {
  rule_id?: number | null;
  name?: string | null;
  domain?: string | null;
  mode?: "auto" | "suggest" | "manual" | null;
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
  const [domains, setDomains] = useState<string[]>([]);
  const [domainsStatus, setDomainsStatus] = useState<"idle" | "loading" | "error" | "ready">("idle");
  const [domainsError, setDomainsError] = useState<string | null>(null);
  const [domainRules, setDomainRules] = useState<DomainRule[]>([]);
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

  function rulesForDomain(domain: string): ResolveRule[] {
    if (!domain) return [];
    return domainRules
      .filter((rule) => (rule.domain ?? "").trim() === domain)
      .map((rule) => ({
        rule_id: rule.id,
        title: rule.tag_name,
        match_domain: rule.domain,
        tags: [rule.tag_name],
      }));
  }

  function resolveChoiceForDomain(domainValue: string | null | undefined): ResolveChoice {
    const base = { domain: "", ruleId: "", applySystemTags: true };
    const domain = (domainValue ?? "").trim();
    if (!domain || domainsStatus !== "ready") return base;
    if (!domains.includes(domain)) return base;
    const rules = rulesForDomain(domain);
    const ruleId = rules.length === 1 && rules[0].rule_id != null ? String(rules[0].rule_id) : "";
    return { domain, ruleId, applySystemTags: true };
  }

  function defaultResolveChoice(item: PreviewItem): ResolveChoice {
    return resolveChoiceForDomain(item.primary_domain);
  }

  async function loadDomains() {
    if (!token || domainsStatus === "loading") return;
    setDomainsStatus("loading");
    setDomainsError(null);
    try {
      const list = await listDomains(token);
      setDomains(list);
      try {
        const rules = await listDomainRules(token);
        setDomainRules(rules);
      } catch {
        setDomainRules([]);
      }
      setDomainsStatus("ready");
    } catch (e: any) {
      setDomains([]);
      setDomainRules([]);
      setDomainsStatus("error");
      setDomainsError("Не удалось загрузить домены. Повторить?");
    }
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
      if (patch.domain !== undefined) {
        const available = rulesForDomain(patch.domain);
        const hasRule = available.some((rule) => String(rule.rule_id ?? "") === next.ruleId);
        if (!hasRule) next.ruleId = "";
      }
      return next;
    });
  }

  const resolveRules = rulesForDomain(resolveChoice.domain);
  const resolveNoteId = resolveItem?.note_id ?? null;
  const resolvePreviewTitle = resolveNoteId ? `#${resolveNoteId}` : "";

  useEffect(() => {
    if (!resolveOpen || domainsStatus !== "ready") return;
    if (resolveChoice.domain || !resolveItem) return;
    setResolveChoice(defaultResolveChoice(resolveItem));
  }, [resolveOpen, domainsStatus, resolveChoice.domain, resolveItem]);

  let resolveDisabledReason: string | null = null;
  if (resolveOpen && resolveItem) {
    if (!resolveNoteId) {
      resolveDisabledReason = "Не выбран элемент";
    } else if (domainsStatus === "loading") {
      resolveDisabledReason = "Домены загружаются";
    } else if (domainsStatus === "error") {
      resolveDisabledReason = "Не удалось загрузить домены. Повторить?";
    } else if (!resolveChoice.domain) {
      resolveDisabledReason = "Выберите домен";
    }
  }

  useEffect(() => {
    if (!resolveOpen) return;
    void loadDomains();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolveOpen, token]);

  useEffect(() => {
    if (domainsStatus !== "ready") return;
    if (!resolveChoice.domain) return;
    if (!domains.includes(resolveChoice.domain)) {
      setResolveChoice((prev) => ({ ...prev, domain: "", ruleId: "" }));
    }
  }, [domains, domainsStatus, resolveChoice.domain]);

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
      const detail = e?.detail || e?.message || "";
      let msg = detail || "Не удалось применить выбор";
      if (detail === "conflict_domain_not_allowed") msg = "Недоступный домен";
      if (detail === "chosen_rule_id not in chosen_domain") msg = "Правило не относится к выбранному домену";
      if (!resolveChoice.domain) msg = "Выберите домен";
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
            aria-label="Закрыть"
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
                  const ruleMode = item.matched_rule?.mode ?? null;
                  const ruleModeLabel =
                    ruleMode === "suggest" ? "suggest" : ruleMode === "manual" ? "manual" : null;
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
                        {ruleModeLabel ? (
                          <div className="small muted" style={{ marginTop: 4 }}>
                            Режим правила: {ruleModeLabel}
                          </div>
                        ) : null}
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
        mode="single"
        noteId={resolveNoteId}
        targetIds={resolveNoteId ? [resolveNoteId] : []}
        domains={domains}
        domainsStatus={domainsStatus}
        domainsError={domainsError}
        rules={resolveRules}
        primaryDomain={resolveItem?.primary_domain}
        previewTitle={resolvePreviewTitle}
        domainsMessage={null}
        choice={resolveChoice}
        busy={resolveLoading}
        error={resolveError}
        applyDisabledReason={resolveDisabledReason}
        onRetryDomains={loadDomains}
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
