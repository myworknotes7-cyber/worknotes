import { useMemo } from "react";
import { resolveAutoSortApply, undoAutoSort } from "../../../api/inbox";
import type { ResolveChoice, ResolveRule } from "../../../components/ResolveModal";
import type { NoteItem } from "../../../api/notes";
import type { PreviewItem } from "../utils/inboxUtils";

export default function useInboxResolveFlow(params: {
  token: string;
  resolveOpen: boolean;
  resolveMode: "single" | "bulk";
  resolveItem: PreviewItem | null;
  resolveTargetIds: number[];
  resolveChoice: ResolveChoice;
  resolveLoading: boolean;
  resolveTargets: PreviewItem[];
  domains: string[];
  domainsStatus: "idle" | "loading" | "error" | "ready";
  domainsError: string | null;
  resolveRules: ResolveRule[];
  resolveError: string | null;
  previewItems: PreviewItem[];
  noteById: Map<number, NoteItem>;
  resumeFocus: { ids: number[]; index: number } | null;
  setResolveOpen: (next: boolean) => void;
  setResolveMode: (next: "single" | "bulk") => void;
  setResolveItem: (next: PreviewItem | null) => void;
  setResolveTargetIds: (next: number[]) => void;
  setResolveChoice: (next: ResolveChoice | ((prev: ResolveChoice) => ResolveChoice)) => void;
  setResolveError: (next: string | null) => void;
  setResolveLoading: (next: boolean) => void;
  setResolveReport: (next: { failed: Array<{ id: number; error: string }> } | null) => void;
  setResumeFocus: (next: { ids: number[]; index: number } | null) => void;
  setFocusIds: (next: number[]) => void;
  setFocusIndex: (next: number) => void;
  defaultResolveChoice: (item: PreviewItem) => ResolveChoice;
  defaultResolveChoiceForItems: (items: PreviewItem[]) => ResolveChoice;
  formatResolveError: (err: any) => string;
  trackRuleSuggestion: (ruleId: string | number | null | undefined, domain?: string | null) => void;
  showToast: (message: string, undo?: (() => Promise<void>) | null) => void;
  loadDomains: () => Promise<void>;
  updateResolveChoice: (next: ResolveChoice) => void;
  loadPreview: () => Promise<void>;
  clearSelection: () => void;
  getNoteLabel: (note: PreviewItem & Partial<NoteItem> & { id: number }) => string;
  noteMeta: (note: NoteItem | null) => string;
}) {
  const {
    token,
    resolveOpen,
    resolveMode,
    resolveItem,
    resolveTargetIds,
    resolveChoice,
    resolveLoading,
    resolveTargets,
    domains,
    domainsStatus,
    domainsError,
    resolveRules,
    resolveError,
    previewItems,
    noteById,
    resumeFocus,
    setResolveOpen,
    setResolveMode,
    setResolveItem,
    setResolveTargetIds,
    setResolveChoice,
    setResolveError,
    setResolveLoading,
    setResolveReport,
    setResumeFocus,
    setFocusIds,
    setFocusIndex,
    defaultResolveChoice,
    defaultResolveChoiceForItems,
    formatResolveError,
    trackRuleSuggestion,
    showToast,
    loadDomains,
    updateResolveChoice,
    loadPreview,
    clearSelection,
    getNoteLabel,
    noteMeta,
  } = params;

  const resolveNoteId = resolveItem?.note_id ?? null;
  const resolveNote = resolveNoteId ? noteById.get(resolveNoteId) ?? null : null;
  const resolvePreviewTitle = resolveNoteId
    ? getNoteLabel({ ...resolveItem, ...resolveNote, id: resolveNoteId })
    : "";
  const resolvePreviewSubtitle = noteMeta(resolveNote);
  let resolveDisabledReason: string | null = null;
  if (resolveOpen) {
    if (!resolveTargets.length) {
      resolveDisabledReason = "РќРµС‚ Р·Р°РјРµС‚РѕРє РґР»СЏ СЂР°Р·Р±РѕСЂР°";
    } else if (domainsStatus === "loading" && !domains.length) {
      resolveDisabledReason = "Р”РѕРјРµРЅС‹ Р·Р°РіСЂСѓР¶Р°СЋС‚СЃСЏ";
    } else if (domainsStatus === "error" && !domains.length) {
      resolveDisabledReason = "РќРµ СѓРґР°Р»РѕСЃСЊ Р·Р°РіСЂСѓР·РёС‚СЊ РґРѕРјРµРЅС‹. РџРѕРІС‚РѕСЂРёС‚Рµ РїРѕРїС‹С‚РєСѓ.";
    } else if (!resolveChoice.domain) {
      resolveDisabledReason = "Р’С‹Р±РµСЂРёС‚Рµ РґРѕРјРµРЅ";
    }
  }

  const openResolve = (item: PreviewItem) => {
    void loadDomains();
    const noteId = item.note_id ?? 0;
    setResolveMode("single");
    setResolveItem(item);
    setResolveTargetIds(noteId ? [noteId] : []);
    setResolveChoice(defaultResolveChoice(item));
    setResolveError(null);
    setResolveLoading(false);
    setResolveReport(null);
    setResolveOpen(true);
  };

  const openResolveBulk = (ids: number[]) => {
    void loadDomains();
    if (ids.length === 1) {
      const item = previewItems.find((entry) => entry.note_id === ids[0]);
      if (item) {
        openResolve(item);
        return;
      }
    }
    const items = ids
      .map((id) => previewItems.find((entry) => entry.note_id === id))
      .filter((entry): entry is PreviewItem => Boolean(entry));
    setResolveMode("bulk");
    setResolveItem(null);
    setResolveTargetIds(ids);
    setResolveChoice(defaultResolveChoiceForItems(items));
    setResolveError(null);
    setResolveLoading(false);
    setResolveReport(null);
    setResolveOpen(true);
  };

  const closeResolve = () => {
    setResolveOpen(false);
    setResolveItem(null);
    setResolveMode("single");
    setResolveTargetIds([]);
    setResolveError(null);
    setResolveLoading(false);
    setResumeFocus(null);
  };

  const onResolveApply = async () => {
    if (!token || resolveLoading) return;
    if (resolveDisabledReason) return;
    if (resolveMode === "bulk") {
      const ids = resolveTargetIds.filter(Boolean);
      if (!ids.length) return;
      setResolveLoading(true);
      setResolveError(null);
      try {
        const failed: Array<{ id: number; error: string }> = [];
        const resolved: number[] = [];
        const runIds: string[] = [];
        const queue = [...ids];
        const concurrency = Math.min(4, queue.length);
        const runWorker = async () => {
          while (queue.length) {
            const id = queue.shift();
            if (!id) continue;
            try {
              const res = await resolveAutoSortApply(token, {
                note_id: id,
                chosen_domain: resolveChoice.domain,
                chosen_rule_id: null,
                apply_system_tags: resolveChoice.applySystemTags,
              });
              if (res.run_id) runIds.push(res.run_id);
              trackRuleSuggestion(resolveChoice.ruleId, resolveChoice.domain);
              resolved.push(id);
            } catch (e: any) {
              failed.push({ id, error: formatResolveError(e) });
            }
          }
        };
        await Promise.all(Array.from({ length: concurrency }, runWorker));
        setResolveReport(failed.length ? { failed } : null);
        const message = failed.length
          ? `Р Р°Р·СЂСѓР»РµРЅРѕ: ${resolved.length}, РѕС€РёР±РєРё: ${failed.length}`
          : `Р Р°Р·СЂСѓР»РµРЅРѕ: ${resolved.length}`;
        showToast(
          message,
          runIds.length
            ? async () => {
                for (const runId of runIds) {
                  await undoAutoSort(token, runId);
                }
                await loadPreview();
                showToast("РћС‚РєР°С‚ РІС‹РїРѕР»РЅРµРЅ.");
              }
            : null
        );
        closeResolve();
        await loadPreview();
        clearSelection();
      } finally {
        setResolveLoading(false);
      }
      return;
    }
    if (!resolveItem) return;
    const noteId = resolveItem.note_id ?? 0;
    if (!noteId) return;
    setResolveLoading(true);
    setResolveError(null);
    try {
      const resume = resumeFocus;
      const res = await resolveAutoSortApply(token, {
        note_id: noteId,
        chosen_domain: resolveChoice.domain,
        chosen_rule_id: resolveChoice.ruleId ? resolveChoice.ruleId : null,
        apply_system_tags: resolveChoice.applySystemTags,
      });
      trackRuleSuggestion(resolveChoice.ruleId, resolveChoice.domain);
      const addedCount = res.added_tags?.length ?? 0;
      const runId = res.run_id ?? null;
      showToast(
        `РџСЂРёРјРµРЅРµРЅРѕ: ${addedCount}`,
        runId
          ? async () => {
              await undoAutoSort(token, runId);
              await loadPreview();
              showToast("РћС‚РєР°С‚ РІС‹РїРѕР»РЅРµРЅ.");
            }
          : null
      );
      closeResolve();
      await loadPreview();
      if (resume && resume.ids.includes(noteId)) {
        const nextIds = resume.ids.filter((id) => id !== noteId);
        if (nextIds.length) {
          const nextIndex = Math.min(resume.index, nextIds.length - 1);
          setFocusIds(nextIds);
          setFocusIndex(nextIndex);
        }
        setResumeFocus(null);
      }
      clearSelection();
    } catch (e: any) {
      const msg = formatResolveError(e);
      setResolveError(msg);
      showToast(msg);
    } finally {
      setResolveLoading(false);
    }
  };

  const resolveModalProps = useMemo(
    () => ({
      open: resolveOpen,
      mode: resolveMode,
      noteId: resolveNoteId,
      targetIds: resolveTargetIds,
      domains,
      domainsStatus,
      domainsError,
      rules: resolveRules,
      primaryDomain: resolveItem?.primary_domain,
      previewTitle: resolvePreviewTitle,
      previewSubtitle: resolvePreviewSubtitle,
      domainsMessage: null,
      choice: resolveChoice,
      busy: resolveLoading,
      error: resolveError ?? null,
      applyDisabledReason: resolveDisabledReason,
      topAligned: true,
      onRetryDomains: loadDomains,
      onClose: closeResolve,
      onApply: onResolveApply,
      onChange: updateResolveChoice,
    }),
    [
      resolveDisabledReason,
      closeResolve,
      domains,
      domainsError,
      domainsStatus,
      loadDomains,
      onResolveApply,
      resolveChoice,
      resolveLoading,
      resolveMode,
      resolveNoteId,
      resolvePreviewSubtitle,
      resolvePreviewTitle,
      resolveRules,
      resolveTargetIds,
      resolveItem,
      updateResolveChoice,
      resolveError,
    ]
  );

  return {
    resolveNoteId,
    resolveNote,
    resolvePreviewTitle,
    resolvePreviewSubtitle,
    resolveDisabledReason,
    openResolve,
    openResolveBulk,
    closeResolve,
    onResolveApply,
    resolveModalProps,
  };
}
