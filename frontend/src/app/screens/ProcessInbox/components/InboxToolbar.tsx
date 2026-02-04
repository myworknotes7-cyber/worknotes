import {
  ArchiveIcon,
  BadgeIcon,
  CheckIcon,
  CircleBackslashIcon,
  Cross2Icon,
  EyeOpenIcon,
  TrashIcon,
} from "@radix-ui/react-icons";

import { Button, Card } from "../../../ui/primitives";

export default function InboxToolbar(props: {
  hasSelection: boolean;
  selectedCount: number;
  actionBusy: boolean;
  allVisibleSelected: boolean;
  hasItems: boolean;
  focusActionLabel: string;
  focusEnabled: boolean;
  onSelectAll: () => void;
  onClearSelection: () => void;
  onTag: () => void;
  onFocus: () => void;
  onArchive: () => void;
  onIgnore: () => void;
  onDelete: () => void;
}) {
  const {
    hasSelection,
    selectedCount,
    actionBusy,
    allVisibleSelected,
    hasItems,
    focusActionLabel,
    focusEnabled,
    onSelectAll,
    onClearSelection,
    onTag,
    onFocus,
    onArchive,
    onIgnore,
    onDelete,
  } = props;

  return (
    <Card className="selectionCard">
      {hasSelection ? (
        <div className="selectionActions" data-testid="selection-actionbar">
          <div data-testid="selection-count" className="flex items-center gap-2">
            Р’С‹Р±СЂР°РЅРѕ:
            <span className="pillAccent">{selectedCount}</span>
          </div>
          {actionBusy ? <div className="small muted">РћР±СЂР°Р±Р°С‚С‹РІР°РµС‚СЃСЏ...</div> : null}
          <Button
            data-testid="action-selectall"
            variant="ghost"
            title={allVisibleSelected ? "РЎРЅСЏС‚СЊ РІС‹РґРµР»РµРЅРёРµ" : "Р’С‹Р±СЂР°С‚СЊ РІСЃРµ"}
            onClick={allVisibleSelected ? onClearSelection : onSelectAll}
            disabled={actionBusy || !hasItems}
            aria-label={allVisibleSelected ? "РЎРЅСЏС‚СЊ РІС‹РґРµР»РµРЅРёРµ" : "Р’С‹Р±СЂР°С‚СЊ РІСЃРµ"}
          >
            <CheckIcon width={14} height={14} className="text-current" />
          </Button>
          <Button
            data-testid="action-clear-selection"
            variant="ghost"
            title="РЎРЅСЏС‚СЊ РІС‹РґРµР»РµРЅРёРµ"
            onClick={onClearSelection}
            disabled={actionBusy}
            aria-label="РЎРЅСЏС‚СЊ РІС‹РґРµР»РµРЅРёРµ"
          >
            <Cross2Icon width={14} height={14} className="text-current" />
          </Button>
          <Button
            data-testid="selection-tag"
            variant="ghost"
            title="РўРµРі"
            onClick={onTag}
            disabled={actionBusy}
            aria-label="РўРµРі"
          >
            <BadgeIcon width={14} height={14} className="text-current" />
          </Button>
          <Button
            data-testid="action-focus"
            variant="primary"
            title={focusActionLabel}
            onClick={onFocus}
            disabled={actionBusy || !focusEnabled}
            aria-label={focusActionLabel}
          >
            <EyeOpenIcon width={14} height={14} className="text-current" />
          </Button>
          <Button
            data-testid="selection-archive"
            variant="ghost"
            title="РђСЂС…РёРІ"
            onClick={onArchive}
            disabled={actionBusy}
            aria-label="РђСЂС…РёРІ"
          >
            <ArchiveIcon width={14} height={14} className="text-current" />
          </Button>
          <Button
            data-testid="selection-ignore"
            variant="ghost"
            title="РРіРЅРѕСЂ"
            onClick={onIgnore}
            disabled={actionBusy}
            aria-label="РРіРЅРѕСЂ"
          >
            <CircleBackslashIcon width={14} height={14} className="text-current" />
          </Button>
          <Button
            data-testid="selection-delete"
            variant="ghost"
            title="РЈРґР°Р»РёС‚СЊ"
            onClick={onDelete}
            disabled={actionBusy}
            aria-label="РЈРґР°Р»РёС‚СЊ"
          >
            <TrashIcon width={14} height={14} className="text-current" />
          </Button>
        </div>
      ) : (
        <div className="selectionActions" data-testid="selection-hint">
          Select items for actions.
        </div>
      )}
    </Card>
  );
}
