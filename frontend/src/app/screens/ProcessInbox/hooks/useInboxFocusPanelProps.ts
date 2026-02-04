import { useCallback, useMemo } from "react";

type FocusDisplayItem = {
  id: number;
  title: string;
  meta: string;
  visual: { kind: string; icon: JSX.Element; thumbUrl?: string };
};

type FocusAggregate = {
  types: Array<{ label: string; count: number }>;
  sources: Array<{ label: string; count: number }>;
};

export default function useInboxFocusPanelProps(params: {
  focusOpen: boolean;
  focusPendingAction: { type: string; ids: number[] } | null;
  focusMulti: boolean;
  focusCount: number;
  focusSubtitle: string;
  focusDisplayItems: FocusDisplayItem[];
  focusAggregate: FocusAggregate;
  selected: Record<number, true>;
  focusInlineAudioId: number | null;
  focusInlineImageId: number | null;
  focusAudioStatusMulti: "idle" | "loading" | "ready" | "error";
  focusAudioErrorMulti: string | null;
  setFocusAudioStatusMulti: (value: "idle" | "loading" | "ready" | "error") => void;
  setFocusAudioErrorMulti: (value: string | null) => void;
  setFocusInlineAudioId: (value: number | null | ((prev: number | null) => number | null)) => void;
  setFocusInlineImageId: (value: number | null | ((prev: number | null) => number | null)) => void;
  setSelectedFor: (id: number, checked: boolean) => void;
  clearSelection: () => void;
  closeFocus: () => void;
  openImageModal: (src: string, title?: string) => void;
  focusVisual: { kind: string; icon: JSX.Element; thumbUrl?: string } | null;
  focusImageEligible: boolean;
  focusImageSrc: string;
  focusDisplayTitle: string;
  focusDisplayType: string;
  focusDisplaySource: string;
  focusAudioEligible: boolean;
  focusAudioSrc: string;
  focusAudioStatus: "idle" | "loading" | "ready" | "error";
  focusAudioError: string | null;
  setFocusAudioStatus: (value: "idle" | "loading" | "ready" | "error") => void;
  setFocusAudioError: (value: string | null) => void;
  focusActionBusy: boolean;
  focusPressedAction: string | null;
  focusId: number;
  focusIds: number[];
  triggerFocusPress: (type: string) => void;
  focusResolveBulk: () => void;
  focusResolve: () => void;
  onCreateRule: () => void;
  setTagModal: (value: { open: boolean; noteIds: number[] }) => void;
  setConfirmIgnore: (value: { open: boolean; noteIds: number[] }) => void;
  setConfirmDelete: (value: { open: boolean; noteIds: number[] }) => void;
  focusTag: () => void;
  focusIgnore: () => Promise<void>;
  focusDelete: () => void;
}) {
  const {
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
  } = params;

  const title = useMemo(
    () => (focusMulti ? "Массовый разбор" : "Ручной разбор"),
    [focusMulti]
  );
  const onToggleInlineAudio = useCallback(
    (id: number) => {
      setFocusInlineAudioId((prev) => (prev === id ? null : id));
    },
    [setFocusInlineAudioId]
  );
  const onToggleInlineImage = useCallback(
    (id: number) => {
      setFocusInlineImageId((prev) => (prev === id ? null : id));
    },
    [setFocusInlineImageId]
  );
  const onClearAll = useCallback(() => {
    clearSelection();
    closeFocus();
  }, [clearSelection, closeFocus]);
  const onResolveBulk = useCallback(() => {
    triggerFocusPress("bulk-resolve");
    focusResolveBulk();
  }, [focusResolveBulk, triggerFocusPress]);
  const onResolveSingle = useCallback(() => {
    triggerFocusPress("resolve");
    focusResolve();
  }, [focusResolve, triggerFocusPress]);
  const onBulkTag = useCallback(() => {
    triggerFocusPress("bulk-tag");
    setTagModal({ open: true, noteIds: focusIds });
  }, [focusIds, setTagModal, triggerFocusPress]);
  const onBulkIgnore = useCallback(() => {
    triggerFocusPress("bulk-ignore");
    setConfirmIgnore({ open: true, noteIds: focusIds });
  }, [focusIds, setConfirmIgnore, triggerFocusPress]);
  const onBulkDelete = useCallback(() => {
    triggerFocusPress("bulk-delete");
    setConfirmDelete({ open: true, noteIds: focusIds });
  }, [focusIds, setConfirmDelete, triggerFocusPress]);
  const onTagSingle = useCallback(() => {
    triggerFocusPress("tag");
    focusTag();
  }, [focusTag, triggerFocusPress]);
  const onIgnoreSingle = useCallback(() => {
    triggerFocusPress("ignore");
    void focusIgnore();
  }, [focusIgnore, triggerFocusPress]);
  const onDeleteSingle = useCallback(() => {
    triggerFocusPress("delete");
    focusDelete();
  }, [focusDelete, triggerFocusPress]);
  const onCreateRuleFocus = useCallback(() => {
    triggerFocusPress("create-rule");
    onCreateRule();
  }, [onCreateRule, triggerFocusPress]);

  return {
    focusPanelProps: {
      isOpen: focusOpen,
      onClose: closeFocus,
      ariaBusy: Boolean(focusPendingAction),
      title,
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
      onToggleInlineAudio,
      onToggleInlineImage,
      onToggleSelected: setSelectedFor,
      onClearAll,
      onOpenImage: openImageModal,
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
      onResolveBulk,
      onResolveSingle,
      onCreateRule: onCreateRuleFocus,
      onBulkTag,
      onBulkIgnore,
      onBulkDelete,
      onTagSingle,
      onIgnoreSingle,
      onDeleteSingle,
    },
  };
}
