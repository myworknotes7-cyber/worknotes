import { useCallback, type Dispatch, type SetStateAction } from "react";
import { FOCUS_PRESS_MS, FOCUS_PULSE_MS, FOCUS_REMOVE_ANIM_MS, FOCUS_SHAKE_MS, type PreviewItem } from "../utils/inboxUtils";
import type { NoteItem } from "../../../api/notes";

// Note: keep imports minimal; avoid pulling large helpers into index.

export default function useInboxFocusActions(params: {
  selectedIds: number[];
  focusIds: number[];
  focusIndex: number;
  focusSelectionMode: boolean;
  setFocusIds: Dispatch<SetStateAction<number[]>>;
  setFocusIndex: Dispatch<SetStateAction<number>>;
  setFocusNote: Dispatch<SetStateAction<NoteItem | null>>;
  setFocusBusy: Dispatch<SetStateAction<boolean>>;
  setFocusPendingAction: Dispatch<SetStateAction<{ type: string; ids: number[] } | null>>;
  setFocusPressedAction: Dispatch<SetStateAction<string | null>>;
  setFocusPulseIds: Dispatch<SetStateAction<Record<number, true>>>;
  setFocusShakeIds: Dispatch<SetStateAction<Record<number, true>>>;
  setRemovingIds: Dispatch<SetStateAction<Record<number, true>>>;
  setFocusSelectionMode: Dispatch<SetStateAction<boolean>>;
  setImageModal: Dispatch<SetStateAction<{ open: boolean; src: string; title: string }>>;
  setSelected: Dispatch<SetStateAction<Record<number, true>>>;
  clearSelection: () => void;
}) {
  const {
    selectedIds,
    focusIds,
    focusIndex,
    focusSelectionMode,
    setFocusIds,
    setFocusIndex,
    setFocusNote,
    setFocusBusy,
    setFocusPendingAction,
    setFocusPressedAction,
    setFocusPulseIds,
    setFocusShakeIds,
    setRemovingIds,
    setFocusSelectionMode,
    setImageModal,
    setSelected,
    clearSelection,
  } = params;

  const openFocusIds = useCallback(
    (ids: number[], startId?: number, fromSelection = false) => {
      if (!ids.length) return;
      const index = startId ? Math.max(0, ids.indexOf(startId)) : 0;
      setFocusIds(ids);
      setFocusIndex(index >= 0 ? index : 0);
      setFocusSelectionMode(fromSelection);
    },
    [setFocusIds, setFocusIndex, setFocusSelectionMode]
  );

  const openFocus = useCallback(
    (item: PreviewItem) => {
      const noteId = item.note_id ?? 0;
      if (!noteId) return;
      const useSelection = selectedIds.length > 0 && selectedIds.includes(noteId);
      const ids = useSelection ? selectedIds : [noteId];
      openFocusIds(ids, noteId, useSelection);
    },
    [openFocusIds, selectedIds]
  );

  const closeFocus = useCallback(() => {
    if (focusSelectionMode) {
      clearSelection();
    }
    setFocusIds([]);
    setFocusIndex(0);
    setFocusNote(null);
    setFocusBusy(false);
    setFocusPendingAction(null);
    setFocusPressedAction(null);
    setFocusPulseIds({});
    setFocusShakeIds({});
    setRemovingIds({});
    setFocusSelectionMode(false);
  }, [
    clearSelection,
    focusSelectionMode,
    setFocusBusy,
    setFocusIds,
    setFocusIndex,
    setFocusNote,
    setFocusPendingAction,
    setFocusPressedAction,
    setFocusPulseIds,
    setFocusSelectionMode,
    setFocusShakeIds,
    setRemovingIds,
  ]);

  const openImageModal = useCallback(
    (src: string, title?: string) => {
      if (!src) return;
      setImageModal({ open: true, src, title: title || "" });
    },
    [setImageModal]
  );

  const closeImageModal = useCallback(() => {
    setImageModal({ open: false, src: "", title: "" });
  }, [setImageModal]);

  const dropFocusIds = useCallback(
    (ids: number[]) => {
      if (!ids.length) return;
      const removeSet = new Set(ids);
      setFocusIds((prev) => {
        if (!prev.length) return prev;
        const currentId = prev[focusIndex];
        const nextIds = prev.filter((id) => !removeSet.has(id));
        if (!nextIds.length) {
          setFocusIndex(0);
          setFocusNote(null);
          setFocusBusy(false);
          return [];
        }
        const currentIndex = prev.indexOf(currentId);
        if (removeSet.has(currentId)) {
          setFocusIndex(Math.min(currentIndex, nextIds.length - 1));
        } else {
          const removedBefore = prev.slice(0, currentIndex).filter((id) => removeSet.has(id)).length;
          setFocusIndex(Math.max(0, currentIndex - removedBefore));
        }
        return nextIds;
      });
    },
    [focusIndex, setFocusBusy, setFocusIds, setFocusIndex, setFocusNote]
  );

  const animateFocusRemoval = useCallback(
    (ids: number[], onComplete: () => void) => {
      if (!ids.length) return;
      setRemovingIds((prev) => {
        const next = { ...prev };
        for (const id of ids) next[id] = true;
        return next;
      });
      window.setTimeout(() => {
        onComplete();
        setRemovingIds((prev) => {
          const next = { ...prev };
          for (const id of ids) delete next[id];
          return next;
        });
      }, FOCUS_REMOVE_ANIM_MS);
    },
    [setRemovingIds]
  );

  const triggerFocusPress = useCallback(
    (action: string) => {
      setFocusPressedAction(action);
      window.setTimeout(() => {
        setFocusPressedAction((prev) => (prev === action ? null : prev));
      }, FOCUS_PRESS_MS);
    },
    [setFocusPressedAction]
  );

  const triggerFocusPulse = useCallback(
    (ids: number[]) => {
      if (!ids.length) return;
      setFocusPulseIds((prev) => {
        const next = { ...prev };
        for (const id of ids) next[id] = true;
        return next;
      });
      window.setTimeout(() => {
        setFocusPulseIds((prev) => {
          const next = { ...prev };
          for (const id of ids) delete next[id];
          return next;
        });
      }, FOCUS_PULSE_MS);
    },
    [setFocusPulseIds]
  );

  const triggerFocusShake = useCallback(
    (ids: number[]) => {
      if (!ids.length) return;
      setFocusShakeIds((prev) => {
        const next = { ...prev };
        for (const id of ids) next[id] = true;
        return next;
      });
      window.setTimeout(() => {
        setFocusShakeIds((prev) => {
          const next = { ...prev };
          for (const id of ids) delete next[id];
          return next;
        });
      }, FOCUS_SHAKE_MS);
    },
    [setFocusShakeIds]
  );

  const setPendingFocusAction = useCallback(
    (type: string, ids: number[]) => {
      if (!focusIds.length) return;
      setFocusPendingAction({ type, ids });
    },
    [focusIds, setFocusPendingAction]
  );

  const clearPendingFocusAction = useCallback(() => {
    setFocusPendingAction(null);
  }, [setFocusPendingAction]);

  const advanceFocusAfterRemoval = useCallback(
    (removedId: number) => {
      setFocusIds((prev) => {
        const currentIndex = prev.indexOf(removedId);
        if (currentIndex == -1) return prev;
        const nextIds = prev.filter((id) => id !== removedId);
        if (!nextIds.length) {
          setFocusIndex(0);
          return [];
        }
        const nextIndex = Math.min(Math.max(currentIndex, 0), nextIds.length - 1);
        setFocusIndex(nextIndex);
        return nextIds;
      });
      setSelected((prev) => {
        if (!prev[removedId]) return prev;
        const next = { ...prev };
        delete next[removedId];
        return next;
      });
    },
    [setFocusIds, setFocusIndex, setSelected]
  );

  return {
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
  };
}
