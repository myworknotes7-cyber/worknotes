import { type Dispatch, type SetStateAction, useCallback, useEffect, useRef, useState } from "react";

import {
  previewAutoSort,
  listNotes,
  type NoteItem,
  getObservedPatternSuggestion,
  type ObservedPatternSuggestion,
} from "../api";
import {
  PREVIEW_MAX_LIMIT,
  PREVIEW_PAGE_SIZE,
  PREVIEW_PAGE_STEP,
  type PreviewItem,
  type SortMode,
} from "../utils/inboxUtils";

type UseInboxStateArgs = {
  token: string;
  onPreviewMerge?: (items: PreviewItem[]) => void;
};

type UseInboxStateResult = {
  previewItems: PreviewItem[];
  setPreviewItems: Dispatch<SetStateAction<PreviewItem[]>>;
  loading: boolean;
  loadMoreBusy: boolean;
  error: string | null;
  showIgnored: boolean;
  setShowIgnored: (value: boolean) => void;
  filtersOpen: boolean;
  setFiltersOpen: (value: boolean) => void;
  sortMode: SortMode;
  setSortMode: (value: SortMode) => void;
  draftShowIgnored: boolean;
  setDraftShowIgnored: (value: boolean) => void;
  draftSortMode: SortMode;
  setDraftSortMode: (value: SortMode) => void;
  search: string;
  setSearch: (value: string) => void;
  hasMorePreview: boolean;
  observedSuggestion: ObservedPatternSuggestion | null;
  setObservedSuggestion: (value: ObservedPatternSuggestion | null) => void;
  inboxItems: NoteItem[];
  inboxTotal: number | null;
  loadPreview: (options?: { limit?: number; offset?: number; append?: boolean }) => Promise<PreviewItem[]>;
  loadMorePreview: () => Promise<void>;
  applyProcessFilters: () => void;
  resetProcessFilters: () => void;
  closeFilters: () => void;
};

function mergePreviewItems(prev: PreviewItem[], next: PreviewItem[]): PreviewItem[] {
  if (!prev.length) return next.slice();
  if (!next.length) return prev.slice();
  const merged = prev.slice();
  const indexById = new Map<number, number>();
  prev.forEach((item, idx) => {
    if (item.note_id != null) indexById.set(item.note_id, idx);
  });
  for (const item of next) {
    const id = item.note_id;
    if (id != null && indexById.has(id)) {
      merged[indexById.get(id)!] = item;
    } else {
      merged.push(item);
      if (id != null) indexById.set(id, merged.length - 1);
    }
  }
  return merged;
}

export default function useInboxState({ token, onPreviewMerge }: UseInboxStateArgs): UseInboxStateResult {
  const [previewItems, setPreviewItems] = useState<PreviewItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadMoreBusy, setLoadMoreBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showIgnored, setShowIgnored] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>("newest");
  const [draftShowIgnored, setDraftShowIgnored] = useState(false);
  const [draftSortMode, setDraftSortMode] = useState<SortMode>("newest");
  const [search, setSearch] = useState("");
  const [hasMorePreview, setHasMorePreview] = useState(true);
  const [observedSuggestion, setObservedSuggestion] = useState<ObservedPatternSuggestion | null>(null);
  const [inboxItems, setInboxItems] = useState<NoteItem[]>([]);
  const [inboxTotal, setInboxTotal] = useState<number | null>(null);
  const previewCountRef = useRef(0);

  useEffect(() => {
    setDraftShowIgnored(showIgnored);
  }, [showIgnored]);

  useEffect(() => {
    setDraftSortMode(sortMode);
  }, [sortMode]);

  useEffect(() => {
    previewCountRef.current = previewItems.length;
  }, [previewItems.length]);

  const loadPreview = useCallback(
    async (options?: { limit?: number; offset?: number; append?: boolean }) => {
      if (!token) return [] as PreviewItem[];
      setLoading(true);
      setError(null);
      try {
        const limit = options?.limit ?? Math.max(previewCountRef.current, PREVIEW_PAGE_SIZE);
        const offset = options?.offset ?? 0;
        const append = options?.append ?? false;
        const [res, suggestion] = await Promise.all([
          previewAutoSort(token, { include_tagged: false, include_ignored: showIgnored, limit, offset }),
          getObservedPatternSuggestion(token).catch(() => null),
        ]);
        const items = (res?.items ?? []) as PreviewItem[];
        let mergedItems = items;
        setPreviewItems((prev) => {
          mergedItems = append ? mergePreviewItems(prev, items) : items;
          return mergedItems;
        });
        setHasMorePreview(items.length >= limit && mergedItems.length < PREVIEW_MAX_LIMIT);
        setObservedSuggestion(suggestion);
        try {
          const inboxRes = await listNotes({ status: "inbox", page: 1, page_size: 200 }, token);
          setInboxItems(inboxRes?.items ?? []);
          setInboxTotal(typeof inboxRes?.total === "number" ? inboxRes.total : null);
        } catch {
          setInboxItems([]);
          setInboxTotal(null);
        }
        onPreviewMerge?.(mergedItems);
        return mergedItems;
      } catch (e: any) {
        setError(e?.message ?? "Не удалось загрузить авторазбор.");
        return [] as PreviewItem[];
      } finally {
        setLoading(false);
      }
    },
    [onPreviewMerge, showIgnored, token]
  );

  const loadMorePreview = useCallback(async () => {
    if (loadMoreBusy || !hasMorePreview) return;
    if (previewItems.length >= PREVIEW_MAX_LIMIT) return;
    setLoadMoreBusy(true);
    try {
      const prevCount = previewItems.length;
      const merged = await loadPreview({ limit: PREVIEW_PAGE_STEP, offset: prevCount, append: true });
      if (merged.length <= prevCount) {
        const nextLimit = Math.min(prevCount + PREVIEW_PAGE_STEP, PREVIEW_MAX_LIMIT);
        await loadPreview({ limit: nextLimit, offset: 0, append: false });
      }
    } finally {
      setLoadMoreBusy(false);
    }
  }, [hasMorePreview, loadMoreBusy, loadPreview, previewItems.length]);

  useEffect(() => {
    setHasMorePreview(true);
    void loadPreview({ limit: PREVIEW_PAGE_SIZE, offset: 0, append: false });
  }, [loadPreview, showIgnored, token]);

  const applyProcessFilters = useCallback(() => {
    setShowIgnored(draftShowIgnored);
    setSortMode(draftSortMode);
    setFiltersOpen(false);
  }, [draftShowIgnored, draftSortMode]);

  const resetProcessFilters = useCallback(() => {
    setDraftShowIgnored(false);
    setDraftSortMode("newest");
    setShowIgnored(false);
    setSortMode("newest");
    setFiltersOpen(false);
  }, []);

  const closeFilters = useCallback(() => {
    setFiltersOpen(false);
    setDraftShowIgnored(showIgnored);
    setDraftSortMode(sortMode);
  }, [showIgnored, sortMode]);

  return {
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
  };
}
