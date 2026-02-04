import { useCallback, useEffect, useMemo, useState } from "react";

import type { PreviewItem } from "../utils/inboxUtils";

type UseInboxSelectionArgs = {
  previewItems: PreviewItem[];
};

type UseInboxSelectionResult = {
  selected: Record<number, true>;
  setSelected: React.Dispatch<React.SetStateAction<Record<number, true>>>;
  selectedIds: number[];
  hasSelection: boolean;
  selectionBarHidden: boolean;
  setSelectionBarHidden: (value: boolean) => void;
  setSelectedFor: (noteId: number, checked: boolean) => void;
  selectAllVisible: (items: PreviewItem[]) => void;
  clearSelection: () => void;
};

export default function useInboxSelection({
  previewItems,
}: UseInboxSelectionArgs): UseInboxSelectionResult {
  const [selected, setSelected] = useState<Record<number, true>>({});
  const [selectionBarHidden, setSelectionBarHidden] = useState(false);

  const selectedIds = useMemo(
    () =>
      Object.keys(selected)
        .map((x) => parseInt(x, 10))
        .filter((n) => Number.isFinite(n)),
    [selected]
  );
  const hasSelection = selectedIds.length > 0;

  useEffect(() => {
    if (!Object.keys(selected).length) return;
    const ids = new Set(
      previewItems
        .map((item) => item.note_id)
        .filter((id): id is number => typeof id === "number")
    );
    setSelected((prev) => {
      const next: Record<number, true> = {};
      for (const key of Object.keys(prev)) {
        const id = parseInt(key, 10);
        if (Number.isFinite(id) && ids.has(id)) next[id] = true;
      }
      return Object.keys(next).length === Object.keys(prev).length ? prev : next;
    });
  }, [previewItems, selected]);


  useEffect(() => {
    if (!selectedIds.length) setSelectionBarHidden(false);
  }, [selectedIds.length]);

  const setSelectedFor = useCallback(
    (noteId: number, checked: boolean) => {
      setSelected((prev) => {
        const next = { ...prev };
        if (checked) next[noteId] = true;
        else delete next[noteId];
        return next;
      });
      setSelectionBarHidden(false);
    },
    []
  );

  const selectAllVisible = useCallback((items: PreviewItem[]) => {
    const next: Record<number, true> = {};
    for (const item of items) {
      const id = item.note_id ?? 0;
      if (id) next[id] = true;
    }
    setSelected(next);
    setSelectionBarHidden(false);
  }, []);

  const clearSelection = useCallback(() => {
    setSelected({});
    setSelectionBarHidden(false);
  }, []);

  return {
    selected,
    setSelected,
    selectedIds,
    hasSelection,
    selectionBarHidden,
    setSelectionBarHidden,
    setSelectedFor,
    selectAllVisible,
    clearSelection,
  };
}
