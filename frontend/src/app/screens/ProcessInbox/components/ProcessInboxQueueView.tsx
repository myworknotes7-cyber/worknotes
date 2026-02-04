import type React from "react";
import { Button, Input } from "../../../../ui/primitives";
import type { NoteItem } from "../../../api/notes";
import ProcessFiltersSheet from "./ProcessFiltersSheet";
import ProcessInboxQueue from "./ProcessInboxQueue";
import type { PreviewItem } from "../utils/inboxUtils";

type ProcessInboxQueueViewProps = {
  listRef: React.MutableRefObject<HTMLDivElement | null>;
  loadMoreRef: React.MutableRefObject<HTMLDivElement | null>;
  filtersOpen: boolean;
  setFiltersOpen: (value: boolean) => void;
  draftShowIgnored: boolean;
  draftSortMode: string;
  closeFilters: () => void;
  resetProcessFilters: () => void;
  applyProcessFilters: () => void;
  setDraftShowIgnored: (value: boolean) => void;
  setDraftSortMode: (value: string) => void;
  selectionBarHidden: boolean;
  hasSelection: boolean;
  selectedIds: number[];
  actionBusy: boolean;
  allVisibleSelected: boolean;
  focusActionLabel: string;
  focusEnabled: boolean;
  filteredItems: PreviewItem[];
  loading: boolean;
  error: string | null;
  search: string;
  setSearch: (value: string) => void;
  hasMorePreview: boolean;
  loadMoreBusy: boolean;
  previewItems: PreviewItem[];
  inboxTotal: number;
  resolveReport: any;
  bulkReport: any;
  setResolveReport: (value: any) => void;
  setBulkReport: (value: any) => void;
  onSelectAll: () => void;
  onClearSelection: () => void;
  onTag: () => void;
  onFocus: () => void;
  onArchive: () => void;
  onIgnore: () => void;
  onDelete: () => void;
  onReload: () => void;
  onLoadMore: () => void;
  groups: Array<{
    key: string;
    label: string;
    items: PreviewItem[];
    visibleItems?: PreviewItem[];
    topSpacer?: number;
    bottomSpacer?: number;
    totalItems?: number;
  }>;
  noteById: Map<number, NoteItem>;
  mode: "queue" | "focus";
  selected: Record<number, true>;
  activeId: number | null;
  ignoreBusyId: number | null;
  onActivate: (id: number | null) => void;
  onSelect: (id: number, checked: boolean) => void;
  onOpenFocus: (ids: number[], index?: number, selectionMode?: boolean) => void;
  onOpenResolve: (item: PreviewItem) => void;
  onOpenImage: (src: string, title?: string) => void;
  onIgnoreItem: (item: PreviewItem) => void;
};

export default function ProcessInboxQueueView({
  listRef,
  loadMoreRef,
  filtersOpen,
  setFiltersOpen,
  draftShowIgnored,
  draftSortMode,
  closeFilters,
  resetProcessFilters,
  applyProcessFilters,
  setDraftShowIgnored,
  setDraftSortMode,
  selectionBarHidden,
  hasSelection,
  selectedIds,
  actionBusy,
  allVisibleSelected,
  focusActionLabel,
  focusEnabled,
  filteredItems,
  loading,
  error,
  search,
  setSearch,
  hasMorePreview,
  loadMoreBusy,
  previewItems,
  inboxTotal,
  resolveReport,
  bulkReport,
  setResolveReport,
  setBulkReport,
  onSelectAll,
  onClearSelection,
  onTag,
  onFocus,
  onArchive,
  onIgnore,
  onDelete,
  onReload,
  onLoadMore,
  groups,
  noteById,
  mode,
  selected,
  activeId,
  ignoreBusyId,
  onActivate,
  onSelect,
  onOpenFocus,
  onOpenResolve,
  onOpenImage,
  onIgnoreItem,
}: ProcessInboxQueueViewProps) {
  return (
    <div className="col" data-testid="manual-queue">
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
        <Button variant="secondary" onClick={onReload} disabled={loading}>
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
        onSelectAll={onSelectAll}
        onClearSelection={onClearSelection}
        onTag={onTag}
        onFocus={onFocus}
        onArchive={onArchive}
        onIgnore={onIgnore}
        onDelete={onDelete}
        onReload={onReload}
        onLoadMore={onLoadMore}
        groups={groups}
        noteById={noteById}
        mode={mode}
        selected={selected}
        activeId={activeId}
        ignoreBusyId={ignoreBusyId}
        onActivate={onActivate}
        onSelect={onSelect}
        onOpenFocus={onOpenFocus}
        onOpenResolve={onOpenResolve}
        onOpenImage={onOpenImage}
        onIgnoreItem={onIgnoreItem}
      />
    </div>
  );
}
