import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import AppShell from "../../components/AppShell";
import ToastUndo from "../../components/ToastUndo";
import ConfirmSheet from "../../components/ConfirmSheet";
import { ignoreAutoSort } from "../../api/inbox";
import { getNote, NoteItem } from "../../api/notes";
import { Button, Input, Select } from "../../../ui/primitives";
import { DisplayNote } from "../../../shared/lib/noteDisplay";
import ProcessInboxQueue from "./components/ProcessInboxQueue";
import FocusPanel from "./components/FocusPanel";
import InboxResolveModal from "./components/InboxResolveModal";
import CreateRuleModal from "./components/CreateRuleModal";
import ConfirmDeleteModal from "./components/ConfirmDeleteModal";
import ImagePreviewModal from "./components/ImagePreviewModal";
import TagModal from "./components/TagModal";
import ObservedPatternBanner from "./components/ObservedPatternBanner";
import ProcessFiltersSheet from "./components/ProcessFiltersSheet";
import useInboxResolve from "./hooks/useInboxResolve";
import useInboxSelection from "./hooks/useInboxSelection";
import useInboxState from "./hooks/useInboxState";
import useInboxBulkActions from "./hooks/useInboxBulkActions";
import useInboxConfirmations from "./hooks/useInboxConfirmations";
import useInboxFocusActions from "./hooks/useInboxFocusActions";
import useInboxDomains from "./hooks/useInboxDomains";
import useInboxFocusItemActions from "./hooks/useInboxFocusItemActions";
import useInboxKeyboardShortcuts from "./hooks/useInboxKeyboardShortcuts";
import useInboxObservedPatterns from "./hooks/useInboxObservedPatterns";
import useInboxResolveFlow from "./hooks/useInboxResolveFlow";
import useInboxToastUndo from "./hooks/useInboxToastUndo";
import { useInboxFocusDerived } from "./hooks/useInboxFocusDerived";
import useInboxFocusNotes from "./hooks/useInboxFocusNotes";
import useInboxFocusMedia from "./hooks/useInboxFocusMedia";
import useInboxScrollMetrics from "./hooks/useInboxScrollMetrics";
import {
  FOCUS_PRESS_MS,
  FOCUS_PULSE_MS,
  FOCUS_REMOVE_ANIM_MS,
  FOCUS_SHAKE_MS,
  GROUPS,
  HELPER_NO_RULE,
  SORT_OPTIONS,
  VIRTUAL_GROUP_GAP,
  VIRTUAL_HEADER_HEIGHT,
  VIRTUAL_OVERSCAN,
  classifyItem,
  formatFocusItemTitle,
  formatPlayerTime,
  formatShortDate,
  getFocusTypeLabel,
  getImageSrc,
  getNoteLabel,
  getNoteVisual,
  getSourceLabel,
  getSuggestionTag,
  hasHardSignal,
  isManualCandidate,
  isSystemTag,
  matchQuery,
  normalizeTagName,
  stripSeedPrefix,
  type BulkReport,
  type GroupKey,
  type PreviewItem,
} from "./utils/inboxUtils";
export default function ProcessInbox(props: { token: string }) {
  const nav = useNavigate();
  const {
    previewItems,
    setPreviewItems,
    loading,
    loadMoreBusy,
    error,
    showIgnored,
    setShowIgnored,
    filtersOpen,
    setFiltersOpen,
    sortMode,
    setSortMode,
    draftShowIgnored,
    setDraftShowIgnored,
    draftSortMode,
    setDraftSortMode,
    search,
    setSearch,
    hasMorePreview,
    observedSuggestion,
    setObservedSuggestion,
    inboxItems,
    inboxTotal,
    loadPreview,
    loadMorePreview,
    applyProcessFilters,
    resetProcessFilters,
    closeFilters,
  } = useInboxState({ token: props.token });
  const {
    resolveOpen,
    setResolveOpen,
    resolveItem,
    setResolveItem,
    resolveMode,
    setResolveMode,
    resolveTargetIds,
    setResolveTargetIds,
    resolveChoice,
    setResolveChoice,
    resolveError,
    setResolveError,
    resolveLoading,
    setResolveLoading,
    resolveReport,
    setResolveReport,
  } = useInboxResolve();
  const {
    selected,
    setSelected,
    selectedIds,
    hasSelection,
    selectionBarHidden,
    setSelectionBarHidden,
    setSelectedFor,
    selectAllVisible,
    clearSelection,
  } = useInboxSelection({ previewItems });
  const [activeId, setActiveId] = useState<number | null>(null);
  const [localTags, setLocalTags] = useState<Record<number, string[]>>({});
  const [actionBusy, setActionBusy] = useState(false);
  const [ignoreBusyId, setIgnoreBusyId] = useState<number | null>(null);
  const [focusIds, setFocusIds] = useState<number[]>([]);
  const [focusIndex, setFocusIndex] = useState(0);
  const [focusNote, setFocusNote] = useState<NoteItem | null>(null);
  const [focusBusy, setFocusBusy] = useState(false);
  const [focusPendingAction, setFocusPendingAction] = useState<{ type: string; ids: number[] } | null>(null);
  const [focusPressedAction, setFocusPressedAction] = useState<string | null>(null);
  const [focusPulseIds, setFocusPulseIds] = useState<Record<number, true>>({});
  const [focusShakeIds, setFocusShakeIds] = useState<Record<number, true>>({});
  const [imageModal, setImageModal] = useState<{ open: boolean; src: string; title: string }>({
    open: false,
    src: "",
    title: "",
  });
  const [resumeFocus, setResumeFocus] = useState<{ ids: number[]; index: number } | null>(null);
  const [focusSelectionMode, setFocusSelectionMode] = useState(false);
  const [bulkReport, setBulkReport] = useState<BulkReport | null>(null);
  const [removingIds, setRemovingIds] = useState<Record<number, true>>({});
  const {
    confirmDelete,
    confirmArchive,
    confirmIgnore,
    tagModal,
    tagValue,
    setConfirmDelete,
    setConfirmArchive,
    setConfirmIgnore,
    setTagModal,
    setTagValue,
    openArchiveConfirm,
    closeConfirmDelete,
    closeConfirmIgnore,
    closeConfirmArchive,
    closeTagModal,
  } = useInboxConfirmations();
  const {
    openFocusIds,
    openFocus,
    closeFocus,
    openImageModal,
    closeImageModal,
    dropFocusIds,
    animateFocusRemoval,
    triggerFocusPress,
    triggerFocusPulse,
    triggerFocusShake,
    setPendingFocusAction,
    clearPendingFocusAction,
    advanceFocusAfterRemoval,
  } = useInboxFocusActions({
    selectedIds,
    focusIds,
    focusIndex,
    focusSelectionMode,
    setFocusIds,
    setFocusIndex,
    setFocusNote,
    setFocusBusy,
    setFocusPendingAction: setFocusPendingAction,
    setFocusPressedAction,
    setFocusPulseIds,
    setFocusShakeIds,
    setRemovingIds,
    setFocusSelectionMode,
    setImageModal,
    setSelected,
    clearSelection,
  });
  const listRef = useRef<HTMLDivElement | null>(null);
  const [viewportHeight, setViewportHeight] = useState<number>(() => (typeof window !== "undefined" ? window.innerHeight : 800));
  const [scrollTop, setScrollTop] = useState<number>(() => (typeof window !== "undefined" ? window.scrollY : 0));
  const [listOffsetTop, setListOffsetTop] = useState(0);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  function formatErrorMessage(err: any, fallback: string) {
    const detail = err?.detail || err?.message;
    if (detail === "NOTE_NOT_FOUND") return "Заметка не найдена";
    return detail || fallback;
  }
  function formatResolveError(err: any) {
    const detail = err?.detail || err?.message || "";
    if (detail === "note not found" || detail === "NOTE_NOT_FOUND") return "Заметка не найдена";
    if (detail === "plan has no items") return "Нет элементов для разбора";
    if (detail === "conflict_domain_not_allowed") return "Недопустимый домен";
    if (detail === "chosen_rule_id not in chosen_domain") return "Правило не относится к выбранному домену";
    if (!resolveChoice.domain) return "Выберите домен";
    return detail || "Не удалось применить разбор";
  }
  const { toastOpen, setToastOpen, toastMsg, showToast, runUndo, undoBusy, canUndo } = useInboxToastUndo({
    formatErrorMessage,
    undoErrorFallback: "Failed to undo action",
  });
  const {
    applyBulkIgnore,
    applyBulkArchive,
    applyBulkDelete,
    applyBulkTag,
    confirmArchiveApply,
    confirmIgnoreApply,
  } = useInboxBulkActions({
    token: props.token,
    actionBusy,
    focusIds,
    setActionBusy,
    setBulkReport,
    setSelected,
    setSelectionBarHidden,
    setConfirmArchive,
    setConfirmIgnore,
    setConfirmDelete,
    setTagModal,
    setTagValue,
    setLocalTags,
    setPreviewItems,
    showToast,
    clearSelection,
    closeFocus,
    loadPreview,
    formatErrorMessage,
    triggerFocusShake,
    triggerFocusPulse,
    setPendingFocusAction,
    clearPendingFocusAction,
    getTagValue: () => tagValue,
    getConfirmArchiveIds: () => confirmArchive.noteIds,
    getConfirmIgnoreIds: () => confirmIgnore.noteIds,
  });
  const { noteById, getFocusNote } = useInboxFocusNotes({
    focusIds,
    inboxItems,
    token: props.token,
    getNote,
  });
  function noteMeta(note: NoteItem | null): string {
    if (!note) return "";
    const parts: string[] = [];
    if (note.type) parts.push(note.type);
    if (note.file_name) {
      const file = note.mime ? `${note.file_name} (${note.mime})` : note.file_name;
      if (!parts.includes(file)) parts.push(file);
    }
    return parts.join(" · ");
  }
  async function onIgnore(item: PreviewItem, ignored: boolean): Promise<boolean> {
    if (!props.token || ignoreBusyId) return false;
    const noteId = item.note_id ?? 0;
    if (!noteId) return false;
    setIgnoreBusyId(noteId);
    try {
      await ignoreAutoSort(props.token, { note_id: noteId, ignored });
      setPreviewItems((prev) => {
        if (!showIgnored && ignored) {
          return prev.filter((entry) => entry.note_id !== noteId);
        }
        return prev.map((entry) => (entry.note_id === noteId ? { ...entry, ignored } : entry));
      });
      await loadPreview();
      const message = ignored ? "Игнор включен" : "Игнор снят";
      showToast(message, async () => {
        await ignoreAutoSort(props.token, { note_id: noteId, ignored: !ignored });
        await loadPreview();
        showToast("Игнор отменен.");
      });
      return true;
    } catch (e: any) {
      showToast(formatErrorMessage(e, "Не удалось применить игнор"));
      return false;
    } finally {
      setIgnoreBusyId(null);
    }
  }
  const manualItems = useMemo(
    () => previewItems.filter(isManualCandidate).filter((item) => showIgnored || !item.ignored),
    [previewItems, showIgnored]
  );
  const filteredItems = useMemo(() => manualItems.filter((item) => matchQuery(item, search)), [manualItems, search]);
  useEffect(() => {
    const allowed = new Set(
      previewItems
        .filter(isManualCandidate)
        .map((item) => item.note_id)
        .filter((id): id is number => Boolean(id))
    );
    setSelected((prev) => {
      const next: Record<number, true> = {};
      for (const key of Object.keys(prev)) {
        const id = Number(key);
        if (allowed.has(id)) next[id] = true;
      }
      if (Object.keys(next).length) {
        setSelectionBarHidden(false);
      }
      return next;
    });
    setLocalTags((prev) => {
      const next: Record<number, string[]> = {};
      for (const key of Object.keys(prev)) {
        const id = Number(key);
        if (allowed.has(id)) next[id] = prev[id];
      }
      return next;
    });
    setActiveId((prev) => (prev && allowed.has(prev) ? prev : null));
  }, [previewItems, setActiveId, setLocalTags, setSelected, setSelectionBarHidden]);
  const filterKey = `${search}|${showIgnored}|${sortMode}`;
  const prevFilterKey = useRef(filterKey);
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
  const focusOpen = focusIds.length > 0;
  const mode: "queue" | "focus" = focusOpen ? "focus" : "queue";
  const allVisibleSelected = filteredItems.length > 0 && selectedIds.length === filteredItems.length;
  const focusEnabled = selectedIds.length >= 1;
  const focusActionLabel = selectedIds.length > 1 ? "Разобрать выбранные" : "Разобрать вручную";
  const rowHeight = mode === "focus" ? 56 : 150;
  useEffect(() => {
    if (focusOpen) return;
    if (prevFilterKey.current !== filterKey && selectedIds.length) {
      clearSelection();
    }
    prevFilterKey.current = filterKey;
  }, [clearSelection, filterKey, focusOpen, selectedIds.length]);
  const viewportStart = Math.max(0, scrollTop - listOffsetTop);
  const viewportEnd = viewportStart + (viewportHeight || 800);
  const virtualGroups = useMemo(() => {
    let offset = 0;
    return grouped.map((group, index) => {
      const totalItems = group.items.length;
      const itemsStart = offset + VIRTUAL_HEADER_HEIGHT;
      const viewStart = viewportStart - itemsStart;
      const viewEnd = viewportEnd - itemsStart;
      const startIndex = Math.max(0, Math.floor(viewStart / rowHeight) - VIRTUAL_OVERSCAN);
      const endIndex = Math.min(totalItems, Math.ceil(viewEnd / rowHeight) + VIRTUAL_OVERSCAN);
      const topSpacer = Math.max(0, startIndex * rowHeight);
      const bottomSpacer = Math.max(0, (totalItems - endIndex) * rowHeight);
      const groupHeight =
        VIRTUAL_HEADER_HEIGHT +
        totalItems * rowHeight +
        (index < grouped.length - 1 ? VIRTUAL_GROUP_GAP : 0);
      const slice = {
        ...group,
        visibleItems: group.items.slice(startIndex, endIndex),
        topSpacer,
        bottomSpacer,
        totalItems,
      };
      offset += groupHeight;
      return slice;
    });
  }, [grouped, rowHeight, viewportEnd, viewportStart]);
  const syncFocusSelection = useCallback(
    (nextSelectedIds: number[]) => {
      if (!focusOpen || !focusSelectionMode) return;
      const selectedSet = new Set(nextSelectedIds);
      const currentId = focusIds[focusIndex] ?? 0;
      const kept = focusIds.filter((id) => selectedSet.has(id));
      const added = nextSelectedIds.filter((id) => !kept.includes(id));
      const nextIds = [...kept, ...added];
      if (!nextIds.length) {
        closeFocus();
        return;
      }
      let nextIndex = 0;
      if (currentId && nextIds.includes(currentId)) {
        nextIndex = nextIds.indexOf(currentId);
      }
      if (nextIds.length === 1) nextIndex = 0;
      const same =
        nextIds.length === focusIds.length && nextIds.every((id, index) => id === focusIds[index]);
      if (!same) setFocusIds(nextIds);
      if (nextIndex !== focusIndex) setFocusIndex(nextIndex);
    },
    [closeFocus, focusIds, focusIndex, focusOpen, focusSelectionMode]
  );
  useEffect(() => {
    syncFocusSelection(selectedIds);
  }, [selectedIds, syncFocusSelection]);
  useEffect(() => {
    if (!hasMorePreview || loadMoreBusy || loading) return;
    const el = loadMoreRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !loadMoreBusy) {
          void loadMorePreview();
        }
      },
      { rootMargin: "240px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMorePreview, loadMoreBusy, loading, previewItems.length]);
  const focusActionBusy = actionBusy || !!focusPendingAction;
  const focusPendingIds = focusPendingAction?.ids ?? [];
  const focusPendingType = focusPendingAction?.type ?? "";

  const {
    focusId,
    focusItem,
    focusCount,
    focusSingle,
    focusMulti,
    focusVisual,
    focusDisplayNote,
    focusDisplayItem,
    focusDisplayTitle,
    focusDisplayType,
    focusDisplaySource,
    focusDisplayPreview,
    focusSubtitle,
    focusAudioEligible,
    focusAudioSrc,
    focusImageEligible,
    focusImageSrc,
    focusDisplayItems,
    focusAudioIds,
    focusAudioCurrentId,
    focusAudioMultiSrc,
    focusAggregate,
  } = useInboxFocusDerived({
    focusIds,
    focusIndex,
    focusNote,
    previewItems,
    noteById,
    getFocusNote,
  });
  const resolveTargets = useMemo(() => {
    if (resolveMode === "single") return resolveItem ? [resolveItem] : [];
    return resolveTargetIds
      .map((id) => previewItems.find((entry) => entry.note_id === id))
      .filter((entry): entry is PreviewItem => Boolean(entry));
  }, [resolveMode, resolveItem, resolveTargetIds, previewItems]);
  const {
    domains,
    domainsStatus,
    domainsError,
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
  } = useInboxDomains({
    token: props.token,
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
  });
  const resolveRules = rulesForDomain(resolveChoice.domain);
  const { observedBusy, onAcceptObserved, onDismissObserved, onIgnoreObserved } = useInboxObservedPatterns({
    token: props.token,
    observedSuggestion,
    setObservedSuggestion,
    loadPreview,
  });
  const {
    resolveNoteId,
    resolveNote,
    resolvePreviewTitle,
    resolvePreviewSubtitle,
    resolveDisabledReason,
    openResolve,
    openResolveBulk,
    closeResolve,
    onResolveApply,
  } = useInboxResolveFlow({
    token: props.token,
    resolveOpen,
    resolveMode,
    resolveItem,
    resolveTargetIds,
    resolveChoice,
    resolveLoading,
    resolveTargets,
    domainsStatus,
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
    loadPreview,
    clearSelection,
    getNoteLabel,
    noteMeta,
  });
  const {
    focusAudioStatus,
    setFocusAudioStatus,
    focusAudioError,
    setFocusAudioError,
    focusAudioStatusMulti,
    setFocusAudioStatusMulti,
    focusAudioErrorMulti,
    setFocusAudioErrorMulti,
    focusAudioIndex,
    setFocusAudioIndex,
    focusInlineAudioId,
    setFocusInlineAudioId,
    focusInlineImageId,
    setFocusInlineImageId,
  } = useInboxFocusMedia({
    focusId,
    focusIds,
    focusMulti,
    focusAudioEligible,
    focusAudioIds,
    setImageModal,
  });
  const {
    focusArchive,
    focusIgnore,
    focusResolve,
    focusResolveBulk,
    focusTag,
    focusDelete,
    applyFocusBulkArchive,
    applyFocusBulkIgnore,
  } = useInboxFocusItemActions({
    focusId,
    focusItem,
    focusIds,
    focusIndex,
    setResumeFocus,
    setTagModal,
    setConfirmDelete,
    openArchiveConfirm,
    setPendingFocusAction,
    clearPendingFocusAction,
    onIgnore,
    applyBulkIgnore,
    triggerFocusShake,
    showToast,
    clearSelection,
    closeFocus,
    openResolve,
    openResolveBulk,
  });

  useInboxScrollMetrics({
    listRef,
    groupedLength: grouped.length,
    previewLength: previewItems.length,
    search,
    hasSelection,
    setViewportHeight,
    setScrollTop,
    setListOffsetTop,
  });
  useInboxKeyboardShortcuts({
    focusOpen,
    focusActionBusy,
    focusMulti,
    focusIds,
    closeFocus,
    focusResolve,
    focusResolveBulk,
    focusArchive,
    applyFocusBulkArchive,
    focusTag,
    setTagModal,
    focusIgnore,
    setConfirmIgnore,
    focusDelete,
    setConfirmDelete,
    triggerFocusPress,
    clearSelection,
    hasSelection,
  });
  useEffect(() => {
    if (!focusId || !focusSingle) {
      setFocusNote(null);
      setFocusBusy(false);
      return;
    }
    let cancelled = false;
    setFocusBusy(true);
    void (async () => {
      try {
        const note = await getNote(props.token, focusId);
        if (!cancelled) setFocusNote(note);
      } catch (e: any) {
        if (!cancelled) {
          showToast(formatErrorMessage(e, "Не удалось загрузить детали заметки"));
        }
    } finally {
      if (!cancelled) setFocusBusy(false);
    }
  })();
  return () => {
      cancelled = true;
    };
  }, [focusIds.join(","), noteById, props.token]);
  return (
    <AppShell
      title="Ручная очередь"
      back
      backFallback="/"
    >
      <div className="col" data-testid="manual-queue">
        <ObservedPatternBanner
          suggestion={observedSuggestion}
          busy={observedBusy}
          onAccept={onAcceptObserved}
          onDismiss={onDismissObserved}
          onIgnore={onIgnoreObserved}
        />
        <div className="row gap-2.5 items-center">
          <Input
            data-testid="manual-search"
            placeholder="Поиск по очереди"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Button variant="secondary" onClick={() => setFiltersOpen(true)} aria-expanded={filtersOpen}>
            Фильтры ▾
          </Button>
          <Button variant="secondary" onClick={() => void loadPreview()} disabled={loading}>
            Обновить
          </Button>
        </div>
        <ProcessFiltersSheet
          open={filtersOpen}
          draftShowIgnored={draftShowIgnored}
          draftSortMode={draftSortMode}
          onClose={closeFilters}
          onReset={resetProcessFilters}
          onApply={applyProcessFilters}
          onDraftShowIgnoredChange={setDraftShowIgnored}
          onDraftSortModeChange={setDraftSortMode}
        />
        <ProcessInboxQueue
          listRef={listRef}
          loadMoreRef={loadMoreRef}
          selectionBarHidden={selectionBarHidden}
          hasSelection={hasSelection}
          selectedIds={selectedIds}
          actionBusy={actionBusy}
          allVisibleSelected={allVisibleSelected}
          focusActionLabel={focusActionLabel}
          focusEnabled={focusEnabled}
          filteredItems={filteredItems}
          loading={loading}
          error={error}
          search={search}
          hasMorePreview={hasMorePreview}
          loadMoreBusy={loadMoreBusy}
          previewItems={previewItems}
          inboxTotal={inboxTotal}
          resolveReport={resolveReport}
          bulkReport={bulkReport}
          setResolveReport={setResolveReport}
          setBulkReport={setBulkReport}
          onSelectAll={() => selectAllVisible(filteredItems)}
          onClearSelection={clearSelection}
          onTag={() => setTagModal({ open: true, noteIds: selectedIds })}
          onFocus={() => openFocusIds(selectedIds, undefined, true)}
          onArchive={() => openArchiveConfirm(selectedIds)}
          onIgnore={() => void applyBulkIgnore(selectedIds)}
          onDelete={() => setConfirmDelete({ open: true, noteIds: selectedIds })}
          onReload={() => void loadPreview()}
          onLoadMore={() => void loadMorePreview()}
          groups={virtualGroups}
          noteById={noteById}
          mode={mode}
          selected={selected}
          activeId={activeId}
          ignoreBusyId={ignoreBusyId}
          onActivate={setActiveId}
          onSelect={setSelectedFor}
          onOpenFocus={openFocus}
          onOpenResolve={openResolve}
          onOpenImage={openImageModal}
          onIgnoreItem={onIgnore}
        />
      </div>
      <InboxResolveModal
        open={resolveOpen}
        mode={resolveMode}
        noteId={resolveNoteId}
        targetIds={resolveTargetIds}
        domains={domains}
        domainsStatus={domainsStatus}
        domainsError={domainsError}
        rules={resolveRules}
        primaryDomain={resolveItem?.primary_domain}
        previewTitle={resolvePreviewTitle}
        previewSubtitle={resolvePreviewSubtitle}
        domainsMessage={null}
        choice={resolveChoice}
        busy={resolveLoading}
        error={resolveError}
        applyDisabledReason={resolveDisabledReason}
        topAligned
        onRetryDomains={loadDomains}
        onClose={closeResolve}
        onApply={onResolveApply}
        onChange={updateResolveChoice}
      />
      <ConfirmSheet
        open={!!ruleSuggestion}
        title={
          ruleSuggestion?.domain
            ? `Добавить правило для ${ruleSuggestion.domain}?`
            : "Добавить правило?"
        }
        confirmText="Создать правило"
        testId="rule-suggestion"
        onCancel={() => setRuleSuggestion(null)}
        onConfirm={() => void applyRuleSuggestion()}
      />
      <FocusPanel
        isOpen={focusIds.length > 0}
        onClose={closeFocus}
        ariaBusy={Boolean(focusPendingAction)}
        title={
          focusMulti
            ? "\u041c\u0430\u0441\u0441\u043e\u0432\u044b\u0439 \u0440\u0430\u0437\u0431\u043e\u0440"
            : "\u0420\u0443\u0447\u043d\u043e\u0439 \u0440\u0430\u0437\u0431\u043e\u0440"
        }
        focusMulti={focusMulti}
        focusCount={focusCount}
        focusSubtitle={focusSubtitle}
        focusDisplayItems={focusDisplayItems}
        focusAggregate={focusAggregate}
        selected={selected}
        focusInlineAudioId={focusInlineAudioId}
        focusInlineImageId={focusInlineImageId}
        focusAudioStatusMulti={focusAudioStatusMulti}
        focusAudioErrorMulti={focusAudioErrorMulti}
        setFocusAudioStatusMulti={setFocusAudioStatusMulti}
        setFocusAudioErrorMulti={setFocusAudioErrorMulti}
        onToggleInlineAudio={(id) => setFocusInlineAudioId((prev) => (prev === id ? null : id))}
        onToggleInlineImage={(id) => setFocusInlineImageId((prev) => (prev === id ? null : id))}
        onToggleSelected={setSelectedFor}
        onClearAll={() => {
          clearSelection();
          closeFocus();
        }}
        onOpenImage={openImageModal}
        focusVisual={focusVisual}
        focusImageEligible={focusImageEligible}
        focusImageSrc={focusImageSrc}
        focusDisplayTitle={focusDisplayTitle}
        focusDisplayType={focusDisplayType}
        focusDisplaySource={focusDisplaySource}
        focusAudioEligible={focusAudioEligible}
        focusAudioSrc={focusAudioSrc}
        focusAudioStatus={focusAudioStatus}
        focusAudioError={focusAudioError}
        setFocusAudioStatus={setFocusAudioStatus}
        setFocusAudioError={setFocusAudioError}
        focusActionBusy={focusActionBusy}
        focusPressedAction={focusPressedAction}
        focusId={focusId}
        onResolveBulk={() => {
          triggerFocusPress("bulk-resolve");
          focusResolveBulk();
        }}
        onResolveSingle={() => {
          triggerFocusPress("resolve");
          focusResolve();
        }}
        onCreateRule={() => {
          triggerFocusPress("create-rule");
          openCreateRule();
        }}
        onBulkTag={() => {
          triggerFocusPress("bulk-tag");
          setTagModal({ open: true, noteIds: focusIds });
        }}
        onBulkIgnore={() => {
          triggerFocusPress("bulk-ignore");
          setConfirmIgnore({ open: true, noteIds: focusIds });
        }}
        onBulkDelete={() => {
          triggerFocusPress("bulk-delete");
          setConfirmDelete({ open: true, noteIds: focusIds });
        }}
        onTagSingle={() => {
          triggerFocusPress("tag");
          focusTag();
        }}
        onIgnoreSingle={() => {
          triggerFocusPress("ignore");
          void focusIgnore();
        }}
        onDeleteSingle={() => {
          triggerFocusPress("delete");
          focusDelete();
        }}
      />
      <CreateRuleModal
        open={createRuleOpen}
        mode={createRuleMode}
        domain={createRuleDomain}
        target={createRuleTarget}
        tag={createRuleTag}
        fileKind={createRuleFileKind}
        domains={domains}
        busy={createRuleBusy}
        onClose={closeCreateRule}
        onModeChange={setCreateRuleMode}
        onDomainChange={setCreateRuleDomain}
        onTargetChange={setCreateRuleTarget}
        onTagChange={setCreateRuleTag}
        onFileKindChange={setCreateRuleFileKind}
        onSubmit={() => void submitCreateRule()}
      />
      <ConfirmDeleteModal
        open={confirmDelete.open}
        noteCount={confirmDelete.noteIds.length}
        busy={actionBusy}
        onClose={closeConfirmDelete}
        onConfirm={() => void applyBulkDelete(confirmDelete.noteIds)}
      />
      <ConfirmSheet
        open={confirmIgnore.open}
        title="Игнорировать выбранные файлы?"
        description="Действие будет применено ко всем выбранным файлам"
        confirmText="Игнорировать"
        testId="manual-confirm-ignore"
        onCancel={closeConfirmIgnore}
        onConfirm={() => void confirmIgnoreApply()}
      />
      <ConfirmSheet
        open={confirmArchive.open}
        title={
          confirmArchive.noteIds.length > 1
            ? `Отправить в архив ${confirmArchive.noteIds.length} заметок?`
            : "Отправить в архив эту заметку?"
        }
        confirmText="В архив"
        testId="manual-confirm-archive"
        onCancel={closeConfirmArchive}
        onConfirm={() => void confirmArchiveApply()}
      />
      <ImagePreviewModal
        open={imageModal.open}
        src={imageModal.src}
        title={imageModal.title}
        onClose={closeImageModal}
      />
      <TagModal
        open={tagModal.open}
        value={tagValue}
        busy={actionBusy}
        disableApply={!normalizeTagName(tagValue) || isSystemTag(normalizeTagName(tagValue))}
        onChange={setTagValue}
        onClose={closeTagModal}
        onApply={() => void applyBulkTag(tagModal.noteIds)}
      />
      <ToastUndo
        open={toastOpen}
        message={toastMsg}
        onClose={() => setToastOpen(false)}
        onUndo={canUndo ? () => void runUndo() : undefined}
        undoLabel="Undo"
        disableUndo={!canUndo || undoBusy}
      />
    </AppShell>
  );
}

