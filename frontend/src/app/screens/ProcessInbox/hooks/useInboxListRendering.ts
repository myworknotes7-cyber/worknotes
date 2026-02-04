import { useCallback, useEffect, useMemo, useRef } from "react";
import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import {
  GROUPS,
  VIRTUAL_GROUP_GAP,
  VIRTUAL_HEADER_HEIGHT,
  VIRTUAL_OVERSCAN,
  classifyItem,
  isManualCandidate,
  matchQuery,
  type GroupKey,
  type PreviewItem,
} from "../utils/inboxUtils";

export default function useInboxListRendering(params: {
  previewItems: PreviewItem[];
  showIgnored: boolean;
  search: string;
  sortMode: string;
  rowHeight: number;
  listOffsetTop: number;
  scrollTop: number;
  viewportHeight: number;
  selectedIds: number[];
  focusIds: number[];
  focusIndex: number;
  focusSelectionMode: boolean;
  focusOpen: boolean;
  setSelected: Dispatch<SetStateAction<Record<number, true>>>;
  setSelectionBarHidden: Dispatch<SetStateAction<boolean>>;
  setLocalTags: Dispatch<SetStateAction<Record<number, string[]>>>;
  setActiveId: Dispatch<SetStateAction<number | null>>;
  clearSelection: () => void;
  closeFocus: () => void;
  setFocusIds: Dispatch<SetStateAction<number[]>>;
  setFocusIndex: Dispatch<SetStateAction<number>>;
  loadMoreRef: MutableRefObject<HTMLDivElement | null>;
  hasMorePreview: boolean;
  loadMoreBusy: boolean;
  loading: boolean;
  loadMorePreview: () => Promise<void>;
}) {
  const {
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
  } = params;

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
  useEffect(() => {
    if (focusOpen) return;
    if (prevFilterKey.current !== filterKey && selectedIds.length) {
      clearSelection();
    }
    prevFilterKey.current = filterKey;
  }, [clearSelection, filterKey, focusOpen, selectedIds.length]);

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
    [closeFocus, focusIds, focusIndex, focusOpen, focusSelectionMode, setFocusIds, setFocusIndex]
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
  }, [hasMorePreview, loadMoreBusy, loading, loadMorePreview, loadMoreRef, previewItems.length]);

  return { manualItems, filteredItems, grouped, virtualGroups };
}
