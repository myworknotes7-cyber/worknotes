import type { RefObject } from "react";

import { Button, Card } from "../../../../ui/primitives";
import { EmptyState, ErrorState, LoadingCard } from "../../../../ui/feedback";
import type { NoteItem } from "../../../api/notes";
import type { BulkReport, ConfirmState, PreviewItem } from "../utils/inboxUtils";

import InboxList from "./InboxList";
import InboxToolbar from "./InboxToolbar";

type ProcessInboxQueueProps = {
  listRef: RefObject<HTMLDivElement | null> | null;
  loadMoreRef: RefObject<HTMLDivElement | null>;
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
  hasMorePreview: boolean;
  loadMoreBusy: boolean;
  previewItems: PreviewItem[];
  inboxTotal: number | null;
  resolveReport: BulkReport | null;
  bulkReport: BulkReport | null;
  setResolveReport: (value: BulkReport | null) => void;
  setBulkReport: (value: BulkReport | null) => void;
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
    visibleItems: PreviewItem[];
    topSpacer?: number;
    bottomSpacer?: number;
  }>;
  noteById: Map<number, NoteItem>;
  mode: "queue" | "focus";
  selected: Record<number, boolean>;
  activeId: number | null;
  ignoreBusyId: number | null;
  onActivate: (noteId: number) => void;
  onSelect: (noteId: number, checked: boolean) => void;
  onOpenFocus: (item: PreviewItem) => void;
  onOpenResolve: (item: PreviewItem) => void;
  onOpenImage: (src: string, title: string) => void;
  onIgnoreItem: (item: PreviewItem, ignored: boolean) => void;
};

export default function ProcessInboxQueue(props: ProcessInboxQueueProps) {
  const {
    listRef,
    loadMoreRef,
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
  } = props;

  return (
    <div className="relative">
      {!selectionBarHidden ? (
        <div className="selectionOverlay" data-testid="selection-toolbar">
          <InboxToolbar
            hasSelection={hasSelection}
            selectedCount={selectedIds.length}
            actionBusy={actionBusy}
            allVisibleSelected={allVisibleSelected}
            hasItems={filteredItems.length > 0}
            focusActionLabel={focusActionLabel}
            focusEnabled={focusEnabled}
            onSelectAll={onSelectAll}
            onClearSelection={onClearSelection}
            onTag={onTag}
            onFocus={onFocus}
            onArchive={onArchive}
            onIgnore={onIgnore}
            onDelete={onDelete}
          />
        </div>
      ) : null}
      <div className={hasSelection ? "selectionSpacer" : undefined}>
        {resolveReport ? (
          <Card className="p-3 mt-2.5" data-testid="resolve-report">
            <div className="font-semibold">Ошибки при разборе</div>
            <details className="mt-2">
              <summary className="small">Список ошибок</summary>
              <div className="col gap-1 mt-1.5">
                {resolveReport.failed.map((entry) => (
                  <div key={entry.id} className="small">
                    #{entry.id}: {entry.error}
                  </div>
                ))}
              </div>
            </details>
            <div className="row mt-2.5">
              <Button variant="secondary" onClick={() => setResolveReport(null)}>
                Закрыть
              </Button>
            </div>
          </Card>
        ) : null}
        {bulkReport ? (
          <Card className="p-3 mt-2.5" data-testid="bulk-report">
            <div className="font-semibold">{bulkReport.title}</div>
            <details className="mt-2">
              <summary className="small">Список ошибок</summary>
              <div className="col gap-1 mt-1.5">
                {bulkReport.failed.map((entry) => (
                  <div key={entry.id} className="small">
                    #{entry.id}: {entry.error}
                  </div>
                ))}
              </div>
            </details>
            <div className="row mt-2.5">
              <Button variant="secondary" onClick={() => setBulkReport(null)}>
                Закрыть
              </Button>
            </div>
          </Card>
        ) : null}
        {loading ? <LoadingCard message="Загружаем очередь разбора..." /> : null}
        {!loading && error ? (
          <ErrorState
            title="Не удалось загрузить очередь"
            message={error}
            actionLabel="Повторить"
            onAction={onReload}
          />
        ) : null}
        {!loading && !error && filteredItems.length === 0 ? (
          <EmptyState
            title="Очередь разбора пуста"
            hint={search ? "Ничего не найдено по запросу." : "Новые файлы появятся после синхронизации."}
          />
        ) : null}
        <InboxList
          groups={groups}
          listRef={listRef}
          noteById={noteById}
          mode={mode}
          hasSelection={hasSelection}
          selected={selected}
          selectedIds={selectedIds}
          activeId={activeId}
          ignoreBusyId={ignoreBusyId}
          onActivate={onActivate}
          onSelect={onSelect}
          onOpenFocus={onOpenFocus}
          onOpenResolve={onOpenResolve}
          onOpenImage={onOpenImage}
          onIgnore={onIgnoreItem}
        />
        {!loading && !error && (hasMorePreview || previewItems.length) ? (
          <div className="mt-2" ref={loadMoreRef}>
            <div className="small muted mb-1.5">
              {search
                ? `Показано ${filteredItems.length}`
                : `Показано ${previewItems.length}${inboxTotal != null ? ` из ${inboxTotal}` : ""}`}
            </div>
            <Button
              data-testid="manual-load-more"
              onClick={onLoadMore}
              disabled={loadMoreBusy}
              variant="secondary"
              className="w-full"
            >
              {loadMoreBusy ? "Загружаем..." : "Показать ещё"}
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
