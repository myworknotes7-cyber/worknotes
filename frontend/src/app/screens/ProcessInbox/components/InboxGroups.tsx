import type { RefObject } from "react";

import { Card } from "../../../../ui/primitives";
import type { NoteItem } from "../../../api/notes";
import type { GroupKey, PreviewItem } from "../utils/inboxUtils";

import InboxVirtualList from "./InboxVirtualList";

export type InboxGroup = {
  key: GroupKey;
  label: string;
  visibleItems: PreviewItem[];
  topSpacer?: number;
  bottomSpacer?: number;
};

type InboxGroupsProps = {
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
};

export default function InboxGroups(props: InboxGroupsProps) {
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
    <div className="col mt-3" ref={listRef}>
      {groups.map((group, index) => (
        <Card
          key={group.key}
          data-testid={`manual-group-${group.key}`}
          className={`p-3 ${index < groups.length - 1 ? "mb-3" : ""}`.trim()}
        >
          <div className="font-semibold">{group.label}</div>
          <InboxVirtualList
            items={group.visibleItems}
            topSpacer={group.topSpacer}
            bottomSpacer={group.bottomSpacer}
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
        </Card>
      ))}
    </div>
  );
}
