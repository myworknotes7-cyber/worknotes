import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { createDomainRule, listDomains, listDomainRules, updateDomainRule, type DomainRule } from "../../../api/domains";
import { createFileKindRule } from "../../../api/fileKindRules";
import { HttpError } from "../../../api/http";
import type { NoteItem } from "../../../api/notes";
import {
  RULE_SUGGESTION_THRESHOLD,
  extractDomain,
  extractExtension,
  loadRuleSuggestionCounts,
  normalizeTagName,
  saveRuleSuggestionCounts,
  type PreviewItem,
} from "../utils/inboxUtils";

import type { ResolveChoice, ResolveRule } from "../../../components/ResolveModal";

type RuleSuggestion = { ruleId: string; domain?: string };

export default function useInboxDomains(params: {
  token: string;
  focusId: number;
  focusItem: PreviewItem | null;
  focusNote: NoteItem | null;
  noteById: Map<number, NoteItem>;
  resolveOpen: boolean;
  resolveChoice: ResolveChoice;
  resolveMode: "single" | "bulk";
  resolveItem: PreviewItem | null;
  resolveTargets: PreviewItem[];
  setResolveChoice: Dispatch<SetStateAction<ResolveChoice>>;
  showToast: (message: string, undo?: (() => Promise<void>) | null) => void;
  formatErrorMessage: (err: any, fallback: string) => string;
  setPendingFocusAction: (type: string, ids: number[]) => void;
  clearPendingFocusAction: () => void;
  loadPreview: () => Promise<void>;
}) {
  const {
    token,
    focusId,
    focusItem,
    focusNote,
    noteById,
    resolveOpen,
    resolveChoice,
    resolveMode,
    resolveItem,
    resolveTargets,
    setResolveChoice,
    showToast,
    formatErrorMessage,
    setPendingFocusAction,
    clearPendingFocusAction,
    loadPreview,
  } = params;

  const [domains, setDomains] = useState<string[]>(["unsorted"]);
  const [domainsStatus, setDomainsStatus] = useState<"idle" | "loading" | "error" | "ready">("ready");
  const [domainsError, setDomainsError] = useState<string | null>(null);
  const [domainRules, setDomainRules] = useState<DomainRule[]>([]);
  const [ruleSuggestion, setRuleSuggestion] = useState<RuleSuggestion | null>(null);
  const [ruleSuggestionBusy, setRuleSuggestionBusy] = useState(false);
  const [createRuleOpen, setCreateRuleOpen] = useState(false);
  const [createRuleMode, setCreateRuleMode] = useState<"domain" | "type" | "extension">("domain");
  const [createRuleDomain, setCreateRuleDomain] = useState("");
  const [createRuleTarget, setCreateRuleTarget] = useState("");
  const [createRuleTag, setCreateRuleTag] = useState("");
  const [createRuleFileKind, setCreateRuleFileKind] = useState("");
  const [createRuleBusy, setCreateRuleBusy] = useState(false);
  const [createRuleError, setCreateRuleError] = useState<string | null>(null);
  const [createRuleSourceId, setCreateRuleSourceId] = useState<number | null>(null);

  const trackRuleSuggestion = useCallback(
    (ruleIdRaw: string | number | null | undefined, domain?: string | null) => {
      const ruleId = ruleIdRaw != null ? String(ruleIdRaw).trim() : "";
      if (!ruleId || ruleSuggestion) return;
      const counts = loadRuleSuggestionCounts();
      const nextCount = (counts[ruleId] ?? 0) + 1;
      if (nextCount >= RULE_SUGGESTION_THRESHOLD) {
        counts[ruleId] = 0;
        saveRuleSuggestionCounts(counts);
        setRuleSuggestion({ ruleId, domain: domain ?? undefined });
        return;
      }
      counts[ruleId] = nextCount;
      saveRuleSuggestionCounts(counts);
    },
    [ruleSuggestion]
  );

  const rulesForDomain = useCallback(
    (domain: string): ResolveRule[] => {
      if (!domain) return [];
      return domainRules
        .filter((rule) => (rule.domain ?? "").trim() === domain)
        .map((rule) => ({
          rule_id: rule.id,
          title: rule.tag_name,
          match_domain: rule.domain,
          tags: [rule.tag_name],
        }));
    },
    [domainRules]
  );

  const resolveChoiceForDomain = useCallback(
    (domainValue: string | null | undefined): ResolveChoice => {
      const base = { domain: "", ruleId: "", applySystemTags: true };
      const domain = (domainValue ?? "").trim();
      if (!domain || domainsStatus !== "ready") return base;
      if (!domains.includes(domain)) return base;
      const rules = rulesForDomain(domain);
      const ruleId = rules.length === 1 && rules[0].rule_id != null ? String(rules[0].rule_id) : "";
      return { domain, ruleId, applySystemTags: true };
    },
    [domains, domainsStatus, rulesForDomain]
  );

  const defaultResolveChoice = useCallback(
    (item: PreviewItem): ResolveChoice => resolveChoiceForDomain(item.primary_domain),
    [resolveChoiceForDomain]
  );

  const defaultResolveChoiceForItems = useCallback(
    (items: PreviewItem[]): ResolveChoice => {
      if (!items.length) return { domain: "", ruleId: "", applySystemTags: true };
      const domainsFromItems = items.map((item) => (item.primary_domain ?? "").trim());
      if (domainsFromItems.some((value) => !value)) return { domain: "", ruleId: "", applySystemTags: true };
      const unique = new Set(domainsFromItems);
      if (unique.size !== 1) return { domain: "", ruleId: "", applySystemTags: true };
      return resolveChoiceForDomain(domainsFromItems[0]);
    },
    [resolveChoiceForDomain]
  );

  const defaultFileKind = useCallback(
    (note: NoteItem | null, item: PreviewItem | null): string => {
      const url = note?.url || item?.detected_urls?.[0] || "";
      const fileName = note?.file_name || "";
      const ext = extractExtension(fileName) || extractExtension(url);
      if (ext) return ext;
      const mime = note?.mime || "";
      if (mime && mime.includes("/")) {
        return `${mime.split("/", 1)[0]}/*`;
      }
      const type = note?.type || "";
      if (type === "photo") return "image/*";
      if (type === "audio" || type === "voice") return "audio/*";
      if (type === "video") return "video/*";
      if (type === "document") return "application/*";
      return "";
    },
    []
  );

  const openCreateRule = useCallback(() => {
    const note = focusNote || noteById.get(focusId) || null;
    const domain = (focusItem?.primary_domain ?? extractDomain(note?.url ?? "")).trim();
    const fileKind = defaultFileKind(note, focusItem);
    const suggestedTag = normalizeTagName(focusItem?.matched_rule?.name ?? note?.suggested_tag ?? "");
    setCreateRuleMode(domain ? "domain" : fileKind ? "type" : "extension");
    setCreateRuleDomain(domain);
    setCreateRuleTarget(domain || domains[0] || "unsorted");
    setCreateRuleTag(suggestedTag);
    setCreateRuleFileKind(fileKind);
    setCreateRuleError(null);
    setCreateRuleSourceId(focusId || null);
    setCreateRuleOpen(true);
  }, [defaultFileKind, domains, focusId, focusItem, focusNote, noteById]);

  const closeCreateRule = useCallback(() => {
    setCreateRuleOpen(false);
    setCreateRuleBusy(false);
    setCreateRuleError(null);
    setCreateRuleSourceId(null);
  }, []);

  const loadDomains = useCallback(async () => {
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
      setDomainsError("РќРµ СѓРґР°Р»РѕСЃСЊ Р·Р°РіСЂСѓР·РёС‚СЊ РґРѕРјРµРЅС‹. РџРѕРІС‚РѕСЂРёС‚СЊ?");
    }
  }, [domainsStatus, token]);

  const applyCreateRule = useCallback(async () => {
    if (!token || createRuleBusy) return;
    const sourceId = createRuleSourceId ?? focusId;
    if (sourceId) {
      setPendingFocusAction("create-rule", [sourceId]);
    }
    setCreateRuleBusy(true);
    setCreateRuleError(null);
    try {
      if (createRuleMode === "domain") {
        const domain = createRuleDomain.trim();
        const tag = normalizeTagName(createRuleTag);
        if (!domain) {
          setCreateRuleError("Р’РІРµРґРёС‚Рµ РґРѕРјРµРЅ.");
          return;
        }
        if (!tag) {
          setCreateRuleError("Р’РІРµРґРёС‚Рµ С‚РµРі.");
          return;
        }
        await createDomainRule(token, {
          domain,
          mode: "manual",
          tag_name: tag,
          include_subdomains: true,
          is_pinned: true,
        });
      } else {
        let kind = createRuleFileKind.trim();
        if (!kind) {
          setCreateRuleError("Р’РІРµРґРёС‚Рµ С‚РёРї РёР»Рё СЂР°СЃС€РёСЂРµРЅРёРµ.");
          return;
        }
        if (!kind.includes("/") && !kind.startsWith(".")) {
          kind = `.${kind}`;
        }
        const target = createRuleTarget.trim();
        if (!target) {
          setCreateRuleError("Р’С‹Р±РµСЂРёС‚Рµ С†РµР»РµРІСѓСЋ РїР°РїРєСѓ.");
          return;
        }
        await createFileKindRule(token, {
          file_kind: kind,
          action: "move_to_domain",
          target_id: target,
        });
      }
      showToast("РџСЂР°РІРёР»Рѕ СЃРѕР·РґР°РЅРѕ.");
      closeCreateRule();
      void loadDomains();
    } catch (e: any) {
      if (e instanceof HttpError && e.status === 409) {
        if (
          e.detail === "RULE_EXISTS" ||
          e.detail === "RULE_DUPLICATE" ||
          e.detail?.startsWith("RULE_CONFLICT")
        ) {
          const msg = "РџРѕС…РѕР¶РµРµ РїСЂР°РІРёР»Рѕ СѓР¶Рµ СЃСѓС‰РµСЃС‚РІСѓРµС‚.";
          showToast(msg);
          setCreateRuleError(msg);
          return;
        }
        return;
      }
      setCreateRuleError(formatErrorMessage(e, "РќРµ СѓРґР°Р»РѕСЃСЊ СЃРѕР·РґР°С‚СЊ РїСЂР°РІРёР»Рѕ."));
    } finally {
      setCreateRuleBusy(false);
      clearPendingFocusAction();
    }
  }, [
    clearPendingFocusAction,
    closeCreateRule,
    createRuleBusy,
    createRuleDomain,
    createRuleFileKind,
    createRuleMode,
    createRuleSourceId,
    createRuleTag,
    createRuleTarget,
    focusId,
    formatErrorMessage,
    loadDomains,
    setPendingFocusAction,
    showToast,
    token,
  ]);

  const applyRuleSuggestion = useCallback(async () => {
    if (!token || !ruleSuggestion || ruleSuggestionBusy) return;
    setRuleSuggestionBusy(true);
    try {
      const rules = await listDomainRules(token);
      const rule = rules.find((item) => String(item.id) === ruleSuggestion.ruleId);
      if (!rule) {
        showToast("РџСЂР°РІРёР»Рѕ РЅРµ РЅР°Р№РґРµРЅРѕ.");
        return;
      }
      if (rule.mode === "auto") {
        showToast("РџСЂР°РІРёР»Рѕ СѓР¶Рµ РїСЂРёРјРµРЅСЏРµС‚СЃСЏ Р°РІС‚РѕРјР°С‚РёС‡РµСЃРєРё.");
        return;
      }
      await updateDomainRule(token, rule.id, {
        domain: rule.domain,
        mode: "auto",
        tag_name: rule.tag_name,
        include_subdomains: rule.include_subdomains,
        is_pinned: rule.is_pinned,
      });
      showToast(`РџСЂР°РІРёР»Рѕ РґР»СЏ ${rule.domain} РІРєР»СЋС‡РµРЅРѕ РІ Р°РІС‚РѕСЂР°Р·Р±РѕСЂ.`);
      await loadPreview();
    } catch (e: any) {
      showToast(formatErrorMessage(e, "РќРµ СѓРґР°Р»РѕСЃСЊ РѕР±РЅРѕРІРёС‚СЊ РїСЂР°РІРёР»Рѕ"));
    } finally {
      setRuleSuggestion(null);
      setRuleSuggestionBusy(false);
    }
  }, [formatErrorMessage, loadPreview, ruleSuggestion, ruleSuggestionBusy, showToast, token]);

  const updateResolveChoice = useCallback(
    (patch: Partial<ResolveChoice>) => {
      setResolveChoice((prev) => {
        const next = { ...prev, ...patch };
        if (patch.domain !== undefined) {
          const available = rulesForDomain(patch.domain);
          const hasRule = available.some((rule) => String(rule.rule_id ?? "") === next.ruleId);
          if (!hasRule) next.ruleId = "";
        }
        return next;
      });
    },
    [rulesForDomain, setResolveChoice]
  );

  useEffect(() => {
    if (!resolveOpen && !createRuleOpen) return;
    void loadDomains();
  }, [createRuleOpen, loadDomains, resolveOpen]);

  useEffect(() => {
    if (!token) return;
    if (domainsStatus !== "idle") return;
    void loadDomains();
  }, [domainsStatus, loadDomains, token]);

  useEffect(() => {
    if (domainsStatus !== "ready") return;
    if (!resolveChoice.domain) return;
    if (!domains.includes(resolveChoice.domain)) {
      setResolveChoice((prev) => ({ ...prev, domain: "", ruleId: "" }));
    }
  }, [domains, domainsStatus, resolveChoice.domain, setResolveChoice]);

  useEffect(() => {
    if (!createRuleOpen) return;
    if (!createRuleTarget && domains.length) {
      setCreateRuleTarget(domains[0]);
    }
  }, [createRuleOpen, createRuleTarget, domains]);

  useEffect(() => {
    if (!resolveOpen || domainsStatus !== "ready") return;
    if (resolveChoice.domain) return;
    if (resolveMode === "single" && resolveItem) {
      const next = defaultResolveChoice(resolveItem);
      if (!next.domain && domains.length) {
        setResolveChoice({ domain: domains[0], ruleId: "", applySystemTags: true });
      } else {
        setResolveChoice(next);
      }
      return;
    }
    if (resolveMode === "bulk") {
      setResolveChoice(defaultResolveChoiceForItems(resolveTargets));
    }
  }, [
    defaultResolveChoice,
    defaultResolveChoiceForItems,
    domains,
    domainsStatus,
    resolveChoice.domain,
    resolveItem,
    resolveMode,
    resolveOpen,
    resolveTargets,
    setResolveChoice,
  ]);

  return {
    domains,
    domainsStatus,
    domainsError,
    domainRules,
    ruleSuggestion,
    ruleSuggestionBusy,
    createRuleOpen,
    createRuleMode,
    createRuleDomain,
    createRuleTarget,
    createRuleTag,
    createRuleFileKind,
    createRuleBusy,
    createRuleError,
    loadDomains,
    openCreateRule,
    closeCreateRule,
    applyCreateRule,
    applyRuleSuggestion,
    setRuleSuggestion,
    setCreateRuleOpen,
    setCreateRuleMode,
    setCreateRuleDomain,
    setCreateRuleTarget,
    setCreateRuleTag,
    setCreateRuleFileKind,
    rulesForDomain,
    defaultResolveChoice,
    defaultResolveChoiceForItems,
    updateResolveChoice,
    trackRuleSuggestion,
  };
}
