import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import AppShell from "../components/AppShell";
import ToastUndo from "../components/ToastUndo";
import ResolveModal, { ResolveChoice, ResolveRule } from "../components/ResolveModal";
import { applyAutoSort, ignoreAutoSort, previewAutoSort, resolveAutoSortApply, undoAutoSort } from "../api/inbox";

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

function groupItems(items: PreviewItem[]): Group[] {
  const groups = new Map<string, PreviewItem[]>();
  for (const item of items) {
    const key =
      item.matched_rule?.name ||
      item.primary_domain ||
      "Р вЂР ВµР В· Р С—РЎР‚Р В°Р Р†Р С‘Р В»Р В°";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(item);
  }
  return Array.from(groups.entries()).map(([key, groupItems]) => ({
    key,
    items: groupItems,
  }));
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
      setPreviewError(e?.message ?? "Р СњР Вµ РЎС“Р Т‘Р В°Р В»Р С•РЎРѓРЎРЉ Р В·Р В°Р С–РЎР‚РЎС“Р В·Р С‘РЎвЂљРЎРЉ Р С—РЎР‚Р ВµР Т‘Р С—РЎР‚Р С•РЎРѓР СР С•РЎвЂљРЎР‚");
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
      setToastMsg(`Р СџРЎР‚Р С‘Р СР ВµР Р…Р ВµР Р…Р С• Р С” ${applied} Р В·Р В°Р СР ВµРЎвЂљР С”Р В°Р С.`);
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
      setToastMsg(`Р С›РЎвЂљР С”Р В°РЎвЂљ Р Р†РЎвЂ№Р С—Р С•Р В»Р Р…Р ВµР Р…: ${undone}`);
      setToastOpen(true);
    } finally {
      setUndoBusy(false);
    }
  }

  function candidateDomains(item: PreviewItem): string[] {
    const domains = item.candidates_domains ?? [];
    return domains.filter((d): d is string => !!d);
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
      setToastMsg(`Р”РѕР±Р°РІР»РµРЅРѕ ${addedCount} С‚РµРіРѕРІ`);
      setToastOpen(true);
      closeResolve();
      await loadPreview();
    } catch (e: any) {
      setResolveError(e?.detail || e?.message || "РќРµ СѓРґР°Р»РѕСЃСЊ РїСЂРёРјРµРЅРёС‚СЊ РІС‹Р±РѕСЂ");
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
      setPreviewError(e?.message ?? "РќРµ СѓРґР°Р»РѕСЃСЊ РѕР±РЅРѕРІРёС‚СЊ СЃС‚Р°С‚СѓСЃ РїСЂРѕРїСѓСЃРєР°");
    } finally {
      setIgnoreBusyId(null);
    }
  }

  const resolveDomains = resolveItem ? candidateDomains(resolveItem) : [];
  const resolveRules = resolveItem ? rulesForDomain(resolveItem, resolveChoice.domain) : [];
  const resolveNoteId = resolveItem?.note_id ?? null;
  let resolveDisabledReason: string | null = null;
  if (resolveOpen && resolveItem) {
    if (!resolveNoteId) {
      resolveDisabledReason = "РќРµРІРѕР·РјРѕР¶РЅРѕ СЂР°Р·СЂСѓР»РёС‚СЊ: РЅРµС‚ РёРґРµРЅС‚РёС„РёРєР°С‚РѕСЂР° Р·Р°РјРµС‚РєРё.";
    } else if (!resolveDomains.length) {
      resolveDisabledReason = "РќРµРІРѕР·РјРѕР¶РЅРѕ СЂР°Р·СЂСѓР»РёС‚СЊ: СЃРµСЂРІРµСЂ РЅРµ РІРµСЂРЅСѓР» СЃРїРёСЃРѕРє РґРѕРјРµРЅРѕРІ. РћР±РЅРѕРІРёС‚Рµ РїСЂРµРґРїСЂРѕСЃРјРѕС‚СЂ.";
    } else if (!resolveChoice.domain) {
      resolveDisabledReason = "Р’С‹Р±РµСЂРёС‚Рµ РґРѕРјРµРЅ.";
    } else if (
      resolveItem.conflict_reason === "MULTI_RULE" &&
      !(resolveItem.candidate_rules ?? []).length
    ) {
      resolveDisabledReason = "РќРµРІРѕР·РјРѕР¶РЅРѕ СЂР°Р·СЂСѓР»РёС‚СЊ: СЃРµСЂРІРµСЂ РЅРµ РІРµСЂРЅСѓР» СЃРїРёСЃРѕРє РїСЂР°РІРёР». РћР±РЅРѕРІРёС‚Рµ РїСЂРµРґРїСЂРѕСЃРјРѕС‚СЂ.";
    }
  }

  const selectedIds = Object.keys(selected)
    .map((x) => parseInt(x, 10))
    .filter((n) => Number.isFinite(n));

  const grouped = useMemo(() => groupItems(preview?.items ?? []), [preview]);

  return (
    <AppShell title="Р С’Р Р†РЎвЂљР С•РЎР‚Р В°Р В·Р В±Р С•РЎР‚" back backFallback="/">
      <div className="row">
        <button
          className={`btn ${section === "preview" ? "btnPrimary" : ""}`}
          onClick={() => setSection("preview")}
        >
          Р СџРЎР‚Р ВµР Т‘Р С—РЎР‚Р С•РЎРѓР СР С•РЎвЂљРЎР‚
        </button>
        <button
          className={`btn ${section === "history" ? "btnPrimary" : ""}`}
          onClick={() => setSection("history")}
        >
          Р ВРЎРѓРЎвЂљР С•РЎР‚Р С‘РЎРЏ
        </button>
      </div>

      {section === "preview" ? (
        <div className="card" style={{ padding: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
            <div>
              <div style={{ fontWeight: 800 }}>Р СџРЎР‚Р ВµР Т‘Р С—РЎР‚Р С•РЎРѓР СР С•РЎвЂљРЎР‚</div>
              {preview?.summary ? (
                <div className="small" style={{ marginTop: 6 }}>
                  Р вЂњР С•РЎвЂљР С•Р Р†Р С•: {preview.summary.ready}, Р Р…РЎС“Р В¶Р Р…Р В° Р С—РЎР‚Р С•Р Р†Р ВµРЎР‚Р С”Р В°: {preview.summary.needs_review}, Р В±Р ВµР В· Р С‘Р В·Р СР ВµР Р…Р ВµР Р…Р С‘Р в„–: {preview.summary.no_changes}
                </div>
              ) : null}
              <label className="small" style={{ marginTop: 6, display: "flex", gap: 6, alignItems: "center" }}>
                <input
                  type="checkbox"
                  checked={showIgnored}
                  onChange={(e) => setShowIgnored(e.target.checked)}
                />
                Показывать пропущенные
              </label>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button className="btn" onClick={() => onApply(selectedIds)} disabled={!selectedIds.length || applyBusy}>
                Р СџРЎР‚Р С‘Р СР ВµР Р…Р С‘РЎвЂљРЎРЉ Р Р†РЎвЂ№Р В±РЎР‚Р В°Р Р…Р Р…Р С•Р Вµ
              </button>
              <button className="btn btnPrimary" onClick={() => onApply()} disabled={applyBusy || !preview?.items?.length}>
                Р СџРЎР‚Р С‘Р СР ВµР Р…Р С‘РЎвЂљРЎРЉ Р Р†РЎРѓР Вµ
              </button>
            </div>
          </div>

          {previewBusy ? <div className="small" style={{ marginTop: 10 }}>Р вЂ”Р В°Р С–РЎР‚РЎС“Р В·Р С”Р В°...</div> : null}
          {previewError ? <div className="small" style={{ marginTop: 10, color: "#b00" }}>{previewError}</div> : null}
          {!previewBusy && !previewError && !preview?.items?.length ? (
            <div className="small" style={{ marginTop: 10 }}>Р СњР ВµРЎвЂЎР ВµР С–Р С• Р С—РЎР‚Р С‘Р СР ВµР Р…РЎРЏРЎвЂљРЎРЉ.</div>
          ) : null}

          <div className="col" style={{ marginTop: 12 }}>
            {grouped.map((group) => (
              <div key={group.key} className="card" style={{ padding: 12 }}>
                <div style={{ fontWeight: 700 }}>{group.key}</div>
                <div className="col" style={{ marginTop: 8 }}>
                  {group.items.map((item) => {
                    const noteId = item.note_id ?? 0;
                    const checked = !!selected[noteId];
                    const tags = item.tags_to_add?.length ? item.tags_to_add.join(" ") : "РІР‚вЂќ";
                    const url = item.detected_urls?.[0] ?? "";
                    const confidenceValue = typeof item.confidence === "number" ? item.confidence.toFixed(2) : null;
                    const conflictReason = item.conflict_reason;
                    const explanations = item.explanations ?? [];
                    const showDiagnostics = Boolean(confidenceValue || conflictReason || explanations.length);
                    const shouldResolve = item.needs_review || item.conflict_reason != null;
                    const isIgnored = !!item.ignored;
                    const ignoreBusy = ignoreBusyId === noteId;
                    const canIgnore = !!noteId && !ignoreBusyId;
                    return (
                      <label key={noteId} className="row" style={{ alignItems: "center" }}>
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
                        <div>
                          <div>
                            <b>#{noteId}</b> {item.primary_domain ? `Р’В· ${item.primary_domain}` : ""}
                          </div>
                          <div className="small">Р СћР ВµР С–Р С‘: {tags}</div>
                          {url ? <div className="small muted">{url}</div> : null}
                          {item.needs_review ? (
                            <div className="small" style={{ color: "#b85b00" }}>Р Р…РЎС“Р В¶Р Р…Р В° Р С—РЎР‚Р С•Р Р†Р ВµРЎР‚Р С”Р В°</div>
                          ) : null}
                          {isIgnored ? (
                            <div className="small muted">пропущено</div>
                          ) : null}
                          <div className="row" style={{ marginTop: 6, flexWrap: "wrap" }}>
                            {shouldResolve ? (
                              <button
                                className="btn"
                                data-testid={`resolve-${noteId}`}
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  openResolve(item);
                                }}
                              >
                                Р Р°Р·СЂСѓР»РёС‚СЊ
                              </button>
                            ) : null}
                            <button
                              className="btn"
                              data-testid={`ignore-${noteId}`}
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                void onIgnore(item, !isIgnored);
                              }}
                              disabled={!canIgnore || ignoreBusy}
                            >
                              {isIgnored ? "Вернуть" : "Пропустить"}
                            </button>
                          </div>
                          {showDiagnostics ? (
                            <div className="small muted" style={{ marginTop: 4 }}>
                              {confidenceValue ? <div>confidence: {confidenceValue}</div> : null}
                              {conflictReason ? <div>reason: {conflictReason}</div> : null}
                              {explanations.length ? (
                                <div>explanations: {explanations.join("; ")}</div>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="card" style={{ padding: 14 }}>
          <div style={{ fontWeight: 800 }}>Р ВРЎРѓРЎвЂљР С•РЎР‚Р С‘РЎРЏ</div>
          <div className="small" style={{ marginTop: 6 }}>
            {runId ? `Р СџР С•РЎРѓР В»Р ВµР Т‘Р Р…Р С‘Р в„– Р В·Р В°Р С—РЎС“РЎРѓР С”: ${runId}` : "Р СџР С•РЎРѓР В»Р ВµР Т‘Р Р…Р С‘Р в„– Р В·Р В°Р С—РЎС“РЎРѓР С”: РІР‚вЂќ"}
          </div>
          <button className="btn btnPrimary" onClick={onUndo} disabled={!runId || undoBusy || !token} style={{ marginTop: 10 }}>
            Р С›РЎвЂљР С”Р В°РЎвЂљР С‘РЎвЂљРЎРЉ Р С—Р С•РЎРѓР В»Р ВµР Т‘Р Р…Р С‘Р в„– Р В·Р В°Р С—РЎС“РЎРѓР С”
          </button>
        </div>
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
      />
    </AppShell>
  );
}

