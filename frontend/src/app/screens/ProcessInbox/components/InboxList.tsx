import type { RefObject } from "react";

import type { NoteItem } from "../../../api/notes";
import type { GroupKey, PreviewItem } from "../utils/inboxUtils";

import InboxGroups from "./InboxGroups";

export type InboxGroup = {
  key: GroupKey;
  label: string;
  visibleItems: PreviewItem[];
  topSpacer?: number;
  bottomSpacer?: number;
};

export default function InboxList(props: {
  groups: InboxGroup[];
  listRef: RefObject<HTMLDivElement | null> | null;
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
}) {
  const {
    groups,
    listRef,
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
    <InboxGroups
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
      onIgnore={onIgnore}
    />
  );
}
