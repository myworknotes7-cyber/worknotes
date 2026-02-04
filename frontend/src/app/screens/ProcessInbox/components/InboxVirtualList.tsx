import { Spacer } from "../../../../ui/primitives";
import type { NoteItem } from "../../../api/notes";
import type { PreviewItem } from "../utils/inboxUtils";

import InboxItem from "./InboxItem";

type InboxVirtualListProps = {
  items: PreviewItem[];
  topSpacer?: number;
  bottomSpacer?: number;
  noteById: Map<number, NoteItem>;
  mode: "queue" | "focus";
  hasSelection: boolean;
  selected: Record<number, boolean>;
  selectedIds: number[];
  activeId: number | null;
  ignoreBusyId: number | null;
  onActivate: (noteId: number) => void;
  onSelect: (noteId: number, checked: boolean) => void;
  onOpenFocus: (item: PreviewItem) => void;
  onOpenResolve: (item: PreviewItem) => void;
  onOpenImage: (src: string, title: string) => void;
  onIgnore: (item: PreviewItem, ignored: boolean) => void;
};

export default function InboxVirtualList(props: InboxVirtualListProps) {
  const {
    items,
    topSpacer,
    bottomSpacer,
    noteById,
    mode,
    hasSelection,
    selected,
    selectedIds,
    activeId,
    ignoreBusyId,
    onActivate,
    onSelect,
    onOpenFocus,
    onOpenResolve,
    onOpenImage,
    onIgnore,
  } = props;

  return (
    <div className="col mt-2.5">
      {topSpacer ? <Spacer height={topSpacer} /> : null}
      {items.map((item) => {
        const noteId = item.note_id ?? 0;
        const note = noteById.get(noteId) ?? null;
        return (
          <InboxItem
            key={noteId}
            item={item}
            note={note}
            mode={mode}
            hasSelection={hasSelection}
            selectedIds={selectedIds}
            checked={!!selected[noteId]}
            active={activeId === noteId}
            ignoreBusyId={ignoreBusyId}
            onActivate={onActivate}
            onSelect={onSelect}
            onOpenFocus={onOpenFocus}
            onOpenResolve={onOpenResolve}
            onOpenImage={onOpenImage}
            onIgnore={onIgnore}
          />
        );
      })}
      {bottomSpacer ? <Spacer height={bottomSpacer} /> : null}
    </div>
  );
}
