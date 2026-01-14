import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import AppShell from "../components/AppShell";
import ToastUndo from "../components/ToastUndo";
import ResolveModal, { ResolveChoice, ResolveRule } from "../components/ResolveModal";
import { applyAutoSort, ignoreAutoSort, previewAutoSort, resolveAutoSortApply, undoAutoSort } from "../api/inbox";

import { Button, Card } from "../../ui/primitives";
import { EmptyState, ErrorState, LoadingCard } from "../../ui/feedback";

type Section = "preview" | "history";

type PreviewItemRule = {
  rule_id?: number | null;
  name?: string | null;
  domain?: string | null;
};

type PreviewCandidateRule = ResolveRule;

type PreviewItem = {
  note_id?: number | null;
  detected_urls?: string[] | null;
  primary_domain?: string | null;
  candidates_domains?: string[];
  candidate_rules?: PreviewCandidateRule[];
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

type PreviewSummary = {
  ready: number;
  needs_review: number;
  no_changes: number;
};

type PreviewResponse = {
  plan_id: string;
  created_at: string;
  items: PreviewItem[];
  summary: PreviewSummary;
};

type Group = {
  key: string;
  items: PreviewItem[];
};

function groupTestId(key: string) {
  if (key === "Без правила") return "autosort-group-no_rule";
  const enc = encodeURIComponent(key || "");
  const safe = enc.replace(/%/g, "_");
  return safe ? `autosort-group-${safe}` : "autosort-group";
}

function groupItems(items: PreviewItem[]): Group[] {
  const groups = new Map<string, PreviewItem[]>();
  for (const item of items) {
    const hasRule = item.matched_rule?.rule_id != null || item.selected_rule_id != null;
    const key = hasRule ? (item.matched_rule?.name || item.primary_domain || "Без правила") : "Без правила";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(item);
  }
  return Array.from(groups.entries()).map(([key, groupItems]) => ({ key, items: groupItems }));
}

export default function AutoSort({ token }: { token: string }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [undoBusy, setUndoBusy] = useState(false);
  const [applyBusy, setApplyBusy] = useState(false);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [toastOpen, setToastOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState("");
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Record<number, true>>({});
  const [showIgnored, setShowIgnored] = useState(false);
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
  const [lastRunId, setLastRunId] = useState<string>(() => {
    try {
      return localStorage.getItem("lastAutoSortRunId") ?? "";
    } catch {
      return "";
    }
  });

  const section = useMemo<Section>(() => {
    return searchParams.get("section") === "history" ? "history" : "preview";
  }, [searchParams]);
  const runId = searchParams.get("run_id") ?? lastRunId;

  function setSection(next: Section) {
    const sp = new URLSearchParams(searchParams);
    if (next === "history") sp.set("section", "history");
    else sp.delete("section");
    setSearchParams(sp, { replace: true });
  }

  function syncRunId(nextRunId: string | null) {
    const sp = new URLSearchParams(searchParams);
    if (nextRunId) sp.set("run_id", nextRunId);
    else sp.delete("run_id");
    setSearchParams(sp, { replace: true });
    setLastRunId(nextRunId ?? "");
    try {
      if (nextRunId) localStorage.setItem("lastAutoSortRunId", nextRunId);
      else localStorage.removeItem("lastAutoSortRunId");
    } catch {
      // ignore storage issues
    }
  }

  async function loadPreview() {
    if (!token) return;
    setPreviewBusy(true);
    setPreviewError(null);
    try {
      const res = await previewAutoSort(token, { include_tagged: false, include_ignored: showIgnored });
      setPreview(res as PreviewResponse);
      setSelected({});
    } catch (e: any) {
      setPreviewError(e?.message ?? "Не удалось загрузить предпросмотр");
    } finally {
      setPreviewBusy(false);
    }
  }

  useEffect(() => {
    if (section === "preview") {
      void loadPreview();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section, token, showIgnored]);

  async function onApply(noteIds?: number[]) {
    if (!token || !preview?.plan_id || applyBusy) return;
    setApplyBusy(true);
    try {
      const res = await applyAutoSort(token, {
        plan_id: preview.plan_id,
        note_ids: noteIds && noteIds.length ? noteIds : undefined,
        apply_needs_review: false,
      });
      const applied = Number(res.applied_count ?? 0);
      setToastMsg(`Применено к ${applied} заметкам.`);
      setToastOpen(true);
      if (res.run_id) syncRunId(res.run_id);
      await loadPreview();
    } finally {
      setApplyBusy(false);
    }
  }

  async function onUndo() {
    if (!token || !runId || undoBusy) return;
    setUndoBusy(true);
    try {
      const res = await undoAutoSort(token, runId);
      if (runId === lastRunId) syncRunId(null);
      const undone = Number(res.undone_count ?? 0);
      setToastMsg(`Откат выполнен: ${undone}`);
      setToastOpen(true);
      await loadPreview();
    } finally {
      setUndoBusy(false);
    }
  }

  function candidateDomains(item: PreviewItem): string[] {
    const domains = item.candidates_domains ?? [];
    const primary = item.primary_domain ?? "";
    const combined = primary && !domains.includes(primary) ? [primary, ...domains] : domains;
    return combined.filter((d): d is string => !!d);
  }

  function rulesForDomain(item: PreviewItem, domain: string): PreviewCandidateRule[] {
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
    if (!noteId) return;
    if (resolveDisabledReason) return;

    setResolveLoading(true);
    setResolveError(null);
    try {
      const res = await resolveAutoSortApply(token, {
        note_id: noteId,
        chosen_domain: resolveChoice.domain,
        chosen_rule_id: resolveChoice.ruleId ? resolveChoice.ruleId : null,
        apply_system_tags: resolveChoice.applySystemTags,
      });
      if (res.run_id) syncRunId(res.run_id);
      const addedCount = res.added_tags?.length ?? 0;
      setToastMsg(`Добавлено ${addedCount} тегов`);
      setToastOpen(true);
      closeResolve();
      await loadPreview();
    } catch (e: any) {
      setResolveError(e?.detail || e?.message || "Не удалось применить выбор");
    } finally {
      setResolveLoading(false);
    }
  }

  async function onIgnore(item: PreviewItem, ignored: boolean) {
    if (!token || ignoreBusyId) return;
    const noteId = item.note_id ?? 0;
    if (!noteId) return;

    setIgnoreBusyId(noteId);
    setPreviewError(null);
    try {
      await ignoreAutoSort(token, { note_id: noteId, ignored });
      await loadPreview();
    } catch (e: any) {
      setPreviewError(e?.message ?? "Не удалось обновить статус пропуска");
    } finally {
      setIgnoreBusyId(null);
    }
  }

  const selectedIds = Object.keys(selected)
    .map((x) => parseInt(x, 10))
    .filter((n) => Number.isFinite(n));

  const grouped = useMemo(() => groupItems(preview?.items ?? []), [preview]);

  return (
    <AppShell title="Авторазбор" back backFallback="/">
      <div className="col">
        <div className="row" style={{ gap: 10 }}>
          <Button variant={section === "preview" ? "primary" : "secondary"} onClick={() => setSection("preview")}>
            Предпросмотр
          </Button>
          <Button variant={section === "history" ? "primary" : "secondary"} onClick={() => setSection("history")}>
            История
          </Button>
        </div>

        {section === "preview" ? (
          <Card className="p-4">
            <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
              <div data-testid="autosort-summary">
                <div style={{ fontWeight: 800 }}>Предпросмотр</div>
                {preview?.summary ? (
                  <div className="small muted" style={{ marginTop: 6 }}>
                    Готово: {preview.summary.ready}, нужна проверка: {preview.summary.needs_review}, без изменений: {preview.summary.no_changes}
                  </div>
                ) : null}
                <label className="small" style={{ marginTop: 8, display: "flex", gap: 8, alignItems: "center" }}>
                  <input type="checkbox" checked={showIgnored} onChange={(e) => setShowIgnored(e.target.checked)} />
                  Показывать пропущенные
                </label>
              </div>

              <div className="row" style={{ gap: 8, flexWrap: "wrap", justifyContent: "flex-end" }}>
                <Button data-testid="autosort-apply-selected" onClick={() => onApply(selectedIds)} disabled={!selectedIds.length || applyBusy || previewBusy}>
                  Применить выбранное
                </Button>
                <Button data-testid="autosort-apply-all" variant="primary" onClick={() => onApply()} disabled={applyBusy || previewBusy || !preview?.items?.length}>
                  Применить всё
                </Button>
              </div>
            </div>

            {previewBusy ? <LoadingCard message="Загрузка предпросмотра..." /> : null}
            {!previewBusy && previewError ? (
              <ErrorState title="Не удалось загрузить" message={previewError} actionLabel="Повторить" onAction={() => void loadPreview()} />
            ) : null}
            {!previewBusy && !previewError && !preview?.items?.length ? (
              <EmptyState title="Нечего применять" hint="Нет новых заметок для авторазбора." actionLabel="Обновить" onAction={() => void loadPreview()} />
            ) : null}

            <div className="col" style={{ marginTop: 12 }}>
              {grouped.map((group) => (
                <Card key={group.key} className="p-3" data-testid={groupTestId(group.key)}>
                  <div style={{ fontWeight: 700 }}>{group.key}</div>

                  <div className="col" style={{ marginTop: 10 }}>
                    {group.items.map((item) => {
                      const noteId = item.note_id ?? 0;
                      const checked = !!selected[noteId];
                      const tags = item.tags_to_add?.length ? item.tags_to_add.join(" ") : "—";
                      const url = item.detected_urls?.[0] ?? "";
                      const confidenceValue = typeof item.confidence === "number" ? item.confidence.toFixed(2) : null;
                      const conflictReason = item.conflict_reason;
                      const explanations = item.explanations ?? [];
                      const showDiagnostics = Boolean(confidenceValue || conflictReason || explanations.length);
                      const noRule = item.matched_rule?.rule_id == null && item.selected_rule_id == null;
                      const shouldResolve = item.needs_review || item.conflict_reason != null || noRule;
                      const isIgnored = !!item.ignored;
                      const ignoreBusy = ignoreBusyId === noteId;
                      const canIgnore = !!noteId && !ignoreBusyId;

                      return (
                        <div key={noteId} className="row" style={{ gap: 10, alignItems: "flex-start" }} data-testid={`autosort-item-${noteId}`}>
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={isIgnored}
                            onChange={(e) => {
                              const next = { ...selected };
                              if (e.target.checked) next[noteId] = true;
                              else delete next[noteId];
                              setSelected(next);
                            }}
                          />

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
                              {shouldResolve ? (
                                <Button data-testid={`resolve-${noteId}`} onClick={() => openResolve(item)} disabled={!noteId}>
                                  Разрулить
                                </Button>
                              ) : null}

                              <Button
                                variant="secondary"
                                data-testid={`ignore-${noteId}`}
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
          </Card>
        ) : (
          <Card className="p-4">
            <div style={{ fontWeight: 800 }}>История</div>
            <div className="small muted" style={{ marginTop: 6 }}>
              {runId ? `Последний запуск: ${runId}` : "Последний запуск: —"}
            </div>

            {!runId ? (
              <div style={{ marginTop: 12 }}>
                <EmptyState title="Нет запусков" hint="Сначала выполните авторазбор на главном экране или в предпросмотре." />
              </div>
            ) : null}

            <Button data-testid="autosort-undo" variant="primary" onClick={onUndo} disabled={!runId || undoBusy || !token} style={{ marginTop: 12 }}>
              Откатить последний запуск
            </Button>
          </Card>
        )}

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
          onUndo={runId ? () => void onUndo() : undefined}
          undoLabel="Undo"
          disableUndo={!runId || undoBusy}
        />
      </div>
    </AppShell>
  );
}
