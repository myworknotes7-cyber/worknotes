import { useEffect } from "react";

export default function useInboxKeyboardShortcuts(params: {
  focusOpen: boolean;
  focusActionBusy: boolean;
  focusMulti: boolean;
  focusIds: number[];
  closeFocus: () => void;
  focusResolve: () => void;
  focusResolveBulk: () => void;
  focusArchive: () => void;
  applyFocusBulkArchive: () => void;
  focusTag: () => void;
  setTagModal: (next: { open: boolean; noteIds: number[] }) => void;
  focusIgnore: () => void | Promise<void>;
  setConfirmIgnore: (next: { open: boolean; noteIds: number[] }) => void;
  focusDelete: () => void;
  setConfirmDelete: (next: { open: boolean; noteIds: number[] }) => void;
  triggerFocusPress: (action: string) => void;
  clearSelection: () => void;
  hasSelection: boolean;
}) {
  const {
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
  } = params;

  useEffect(() => {
    if (!focusOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      const key = event.key;
      if (key === "Escape") {
        event.preventDefault();
        closeFocus();
        return;
      }
      if (focusActionBusy) return;
      if (key === "Enter") {
        event.preventDefault();
        if (focusMulti) {
          triggerFocusPress("bulk-resolve");
          focusResolveBulk();
        } else {
          triggerFocusPress("resolve");
          focusResolve();
        }
        return;
      }
      if (key.toLowerCase() === "a") {
        event.preventDefault();
        if (focusMulti) {
          triggerFocusPress("bulk-archive");
          applyFocusBulkArchive();
        } else {
          triggerFocusPress("archive");
          focusArchive();
        }
        return;
      }
      if (key.toLowerCase() === "t") {
        event.preventDefault();
        if (focusMulti) {
          triggerFocusPress("bulk-tag");
          setTagModal({ open: true, noteIds: focusIds });
        } else {
          triggerFocusPress("tag");
          focusTag();
        }
        return;
      }
      if (key.toLowerCase() === "i") {
        event.preventDefault();
        if (focusMulti) {
          triggerFocusPress("bulk-ignore");
          setConfirmIgnore({ open: true, noteIds: focusIds });
        } else {
          triggerFocusPress("ignore");
          void focusIgnore();
        }
        return;
      }
      if (key.toLowerCase() === "d") {
        event.preventDefault();
        if (focusMulti) {
          triggerFocusPress("bulk-delete");
          setConfirmDelete({ open: true, noteIds: focusIds });
        } else {
          triggerFocusPress("delete");
          focusDelete();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    applyFocusBulkArchive,
    closeFocus,
    focusActionBusy,
    focusArchive,
    focusDelete,
    focusIgnore,
    focusIds,
    focusMulti,
    focusOpen,
    focusResolve,
    focusResolveBulk,
    focusTag,
    setConfirmDelete,
    setConfirmIgnore,
    setTagModal,
    triggerFocusPress,
  ]);

  useEffect(() => {
    if (!hasSelection || focusOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if (event.key === "Escape") {
        event.preventDefault();
        clearSelection();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [clearSelection, focusOpen, hasSelection]);
}
