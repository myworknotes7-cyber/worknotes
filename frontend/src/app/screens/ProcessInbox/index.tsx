import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import AppShell from "../../components/AppShell";
import { getNote, NoteItem } from "../../api/notes";
import FocusPanel from "./components/FocusPanel";
import ProcessInboxOverlays from "./components/ProcessInboxOverlays";
import ObservedPatternBanner from "./components/ObservedPatternBanner";
import ProcessInboxQueueView from "./components/ProcessInboxQueueView";
import useInboxResolve from "./hooks/useInboxResolve";
import useInboxSelection from "./hooks/useInboxSelection";
import useInboxState from "./hooks/useInboxState";
import useInboxBulkActions from "./hooks/useInboxBulkActions";
import useInboxConfirmations from "./hooks/useInboxConfirmations";
import useInboxFocusActions from "./hooks/useInboxFocusActions";
import useInboxDomains from "./hooks/useInboxDomains";
import useInboxDomainRulesUI from "./hooks/useInboxDomainRulesUI";
import useInboxFocusItemActions from "./hooks/useInboxFocusItemActions";
import useInboxFocusPanelProps from "./hooks/useInboxFocusPanelProps";
import useInboxIgnoreAction from "./hooks/useInboxIgnoreAction";
import useInboxKeyboardShortcuts from "./hooks/useInboxKeyboardShortcuts";
import useInboxListRendering from "./hooks/useInboxListRendering";
import useInboxObservedPatterns from "./hooks/useInboxObservedPatterns";
import useInboxResolveFlow from "./hooks/useInboxResolveFlow";
import useInboxToastUndo from "./hooks/useInboxToastUndo";
import { useInboxFocusDerived } from "./hooks/useInboxFocusDerived";
import useInboxFocusNotes from "./hooks/useInboxFocusNotes";
import useInboxFocusMedia from "./hooks/useInboxFocusMedia";
import useInboxScrollMetrics from "./hooks/useInboxScrollMetrics";
import { formatInboxErrorMessage, formatResolveError } from "./utils/inboxErrors";
import {
  FOCUS_PRESS_MS,
  FOCUS_PULSE_MS,
  FOCUS_REMOVE_ANIM_MS,
  FOCUS_SHAKE_MS,
  HELPER_NO_RULE,
  SORT_OPTIONS,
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
  isSystemTag,
  normalizeTagName,
  stripSeedPrefix,
  type BulkReport,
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
  const formatErrorMessage = formatInboxErrorMessage;
  const resolveErrorFormatter = (err: any) => formatResolveError(err, resolveChoice.domain);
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
    return parts.join(" ? ");
  }
  const { onIgnore, ignoreBusyId } = useInboxIgnoreAction({
    token: props.token,
    showIgnored,
    setPreviewItems,
    loadPreview,
    showToast,
    formatErrorMessage,
  });
  const focusOpen = focusIds.length > 0;
  const mode: "queue" | "focus" = focusOpen ? "focus" : "queue";
  const rowHeight = mode === "focus" ? 56 : 150;
  const { filteredItems, grouped, virtualGroups } = useInboxListRendering({
    previewItems,
    showIgnored,
    search,
    sortMode,
    rowHeight,
    listOffsetTop,
    scrollTop,
    viewportHeight,
    selectedIds,
    focusIds,
    focusIndex,
    focusSelectionMode,
    focusOpen,
    setSelected,
    setSelectionBarHidden,
    setLocalTags,
    setActiveId,
    clearSelection,
    closeFocus,
    setFocusIds,
    setFocusIndex,
    loadMoreRef,
    hasMorePreview,
    loadMoreBusy,
    loading,
    loadMorePreview,
  });
  const allVisibleSelected = filteredItems.length > 0 && selectedIds.length === filteredItems.length;
  const focusEnabled = selectedIds.length >= 1;
  const focusActionLabel = selectedIds.length > 1 ? "Разобрать выбранные" : "Разобрать вручную";
  const focusActionBusy = actionBusy || !!focusPendingAction;
  const {
    focusId,
    focusItem,
    focusCount,
    focusSingle,
    focusMulti,
    focusVisual,
    focusDisplayTitle,
    focusDisplayType,
    focusDisplaySource,
    focusSubtitle,
    focusAudioEligible,
    focusAudioSrc,
    focusImageEligible,
    focusImageSrc,
    focusDisplayItems,
    focusAudioIds,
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
  const { resolveRules, onCreateRule, createRuleModalProps } = useInboxDomainRulesUI({
    resolveChoice,
    rulesForDomain,
    domains,
    createRuleOpen,
    createRuleMode,
    createRuleDomain,
    createRuleTarget,
    createRuleTag,
    createRuleFileKind,
    createRuleBusy,
    openCreateRule,
    closeCreateRule,
    setCreateRuleMode,
    setCreateRuleDomain,
    setCreateRuleTarget,
    setCreateRuleTag,
    setCreateRuleFileKind,
    applyCreateRule,
  });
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
    openResolve,
    openResolveBulk,
    closeResolve,
    onResolveApply,
    resolveModalProps,
  } = useInboxResolveFlow({
    token: props.token,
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
    formatResolveError: resolveErrorFormatter,
    trackRuleSuggestion,
    showToast,
    loadDomains,
    updateResolveChoice,
    loadPreview,
    clearSelection,
    getNoteLabel,
    noteMeta,
    resolveError,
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
  const { focusPanelProps } = useInboxFocusPanelProps({
    focusOpen,
    focusPendingAction,
    focusMulti,
    focusCount,
    focusSubtitle,
    focusDisplayItems,
    focusAggregate,
    selected,
    focusInlineAudioId,
    focusInlineImageId,
    focusAudioStatusMulti,
    focusAudioErrorMulti,
    setFocusAudioStatusMulti,
    setFocusAudioErrorMulti,
    setFocusInlineAudioId,
    setFocusInlineImageId,
    setSelectedFor,
    clearSelection,
    closeFocus,
    openImageModal,
    focusVisual,
    focusImageEligible,
    focusImageSrc,
    focusDisplayTitle,
    focusDisplayType,
    focusDisplaySource,
    focusAudioEligible,
    focusAudioSrc,
    focusAudioStatus,
    focusAudioError,
    setFocusAudioStatus,
    setFocusAudioError,
    focusActionBusy,
    focusPressedAction,
    focusId,
    focusIds,
    triggerFocusPress,
    focusResolveBulk,
    focusResolve,
    onCreateRule,
    setTagModal,
    setConfirmIgnore,
    setConfirmDelete,
    focusTag,
    focusIgnore,
    focusDelete,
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
      <ObservedPatternBanner
        suggestion={observedSuggestion}
        busy={observedBusy}
        onAccept={onAcceptObserved}
        onDismiss={onDismissObserved}
        onIgnore={onIgnoreObserved}
      />
      <ProcessInboxQueueView
        listRef={listRef}
        loadMoreRef={loadMoreRef}
        filtersOpen={filtersOpen}
        setFiltersOpen={setFiltersOpen}
        draftShowIgnored={draftShowIgnored}
        draftSortMode={draftSortMode}
        closeFilters={closeFilters}
        resetProcessFilters={resetProcessFilters}
        applyProcessFilters={applyProcessFilters}
        setDraftShowIgnored={setDraftShowIgnored}
        setDraftSortMode={setDraftSortMode}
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
        setSearch={setSearch}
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
      <FocusPanel {...focusPanelProps} />
      <ProcessInboxOverlays
        resolveModalProps={resolveModalProps}
        ruleSuggestion={ruleSuggestion}
        onCancelRuleSuggestion={() => setRuleSuggestion(null)}
        onConfirmRuleSuggestion={() => void applyRuleSuggestion()}
        createRuleModalProps={createRuleModalProps}
        confirmDelete={confirmDelete}
        actionBusy={actionBusy}
        onCloseConfirmDelete={closeConfirmDelete}
        onConfirmDelete={() => void applyBulkDelete(confirmDelete.noteIds)}
        confirmIgnore={confirmIgnore}
        confirmArchive={confirmArchive}
        onCloseConfirmIgnore={closeConfirmIgnore}
        onConfirmIgnore={() => void confirmIgnoreApply()}
        onCloseConfirmArchive={closeConfirmArchive}
        onConfirmArchive={() => void confirmArchiveApply()}
        imageModal={imageModal}
        onCloseImageModal={closeImageModal}
        tagModal={tagModal}
        tagValue={tagValue}
        onTagChange={setTagValue}
        onCloseTagModal={closeTagModal}
        onApplyTag={() => void applyBulkTag(tagModal.noteIds)}
        disableTagApply={!normalizeTagName(tagValue) || isSystemTag(normalizeTagName(tagValue))}
        toastOpen={toastOpen}
        toastMsg={toastMsg}
        onCloseToast={() => setToastOpen(false)}
        onUndo={canUndo ? () => void runUndo() : undefined}
        undoLabel="Undo"
        disableUndo={!canUndo || undoBusy}
      />
    </AppShell>
  );
}

