import type { Dispatch, SetStateAction } from "react";
import type { PreviewItem } from "../utils/inboxUtils";

export default function useInboxFocusItemActions(params: {
  focusId: number;
  focusItem: PreviewItem | null;
  focusIds: number[];
  focusIndex: number;
  setResumeFocus: Dispatch<SetStateAction<{ ids: number[]; index: number } | null>>;
  setTagModal: Dispatch<SetStateAction<{ open: boolean; noteIds: number[] }>>;
  setConfirmDelete: Dispatch<SetStateAction<{ open: boolean; noteIds: number[] }>>;
  openArchiveConfirm: (noteIds: number[]) => void;
  setPendingFocusAction: (type: string, ids: number[]) => void;
  clearPendingFocusAction: () => void;
  onIgnore: (item: PreviewItem, ignored: boolean) => Promise<boolean>;
  applyBulkIgnore: (noteIds: number[]) => Promise<{ succeeded: number[]; failed: Array<{ id: number; error: string }> } | undefined>;
  triggerFocusShake: (ids: number[]) => void;
  showToast: (message: string, undo?: (() => Promise<void>) | null) => void;
  clearSelection: () => void;
  closeFocus: () => void;
  openResolve: (item: PreviewItem) => void;
  openResolveBulk: (ids: number[]) => void;
}) {
  const {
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
  } = params;

  const focusArchive = () => {
    if (!focusId) return;
    openArchiveConfirm([focusId]);
  };

  const focusIgnore = async () => {
    if (!focusItem) return;
    const removedId = focusItem.note_id ?? 0;
    if (!removedId) return;
    setPendingFocusAction("ignore", [removedId]);
    const ok = await onIgnore(focusItem, true);
    clearPendingFocusAction();
    if (!ok) {
      triggerFocusShake([removedId]);
      return;
    }
    clearSelection();
    closeFocus();
  };

  const focusResolve = () => {
    if (!focusItem) return;
    setResumeFocus({ ids: focusIds, index: focusIndex });
    closeFocus();
    openResolve(focusItem);
  };

  const focusResolveBulk = () => {
    if (!focusIds.length) return;
    closeFocus();
    openResolveBulk(focusIds);
  };

  const focusTag = () => {
    if (!focusId) return;
    setTagModal({ open: true, noteIds: [focusId] });
  };

  const focusDelete = () => {
    if (!focusId) return;
    setConfirmDelete({ open: true, noteIds: [focusId] });
  };

  const applyFocusBulkArchive = () => {
    if (!focusIds.length) return;
    openArchiveConfirm(focusIds);
  };

  const applyFocusBulkIgnore = async () => {
    if (!focusIds.length) return;
    setPendingFocusAction("bulk-ignore", focusIds);
    const result = await applyBulkIgnore(focusIds);
    clearPendingFocusAction();
    if (!result) return;
    if (result.failed.length) {
      triggerFocusShake(result.failed.map((entry) => entry.id));
      showToast("Operation failed, try again.");
    }
    clearSelection();
    closeFocus();
  };

  return {
    focusArchive,
    focusIgnore,
    focusResolve,
    focusResolveBulk,
    focusTag,
    focusDelete,
    applyFocusBulkArchive,
    applyFocusBulkIgnore,
  };
}
