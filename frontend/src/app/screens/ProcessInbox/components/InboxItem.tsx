import { Button, Checkbox } from "../../../ui/primitives";

import { ImageViewer, FileVisual } from "./MediaPreview";
import {
  HELPER_NO_RULE,
  formatShortDate,
  getImageSrc,
  getNoteLabel,
  getNoteVisual,
  getSourceLabel,
  getSuggestionTag,
  hasHardSignal,
  type PreviewItem,
} from "../utils/inboxUtils";
import type { NoteItem } from "../../../api/notes";

export default function InboxItem(props: {
  item: PreviewItem;
  note: NoteItem | null;
  mode: "queue" | "focus";
  hasSelection: boolean;
  selectedIds: number[];
  checked: boolean;
  active: boolean;
  ignoreBusyId: number | null;
  onActivate: (noteId: number) => void;
  onSelect: (noteId: number, checked: boolean) => void;
  onOpenFocus: (item: PreviewItem) => void;
  onOpenResolve: (item: PreviewItem) => void;
  onOpenImage: (src: string, title: string) => void;
  onIgnore: (item: PreviewItem, ignored: boolean) => void;
}) {
  const {
    item,
    note,
    mode,
    hasSelection,
    selectedIds,
    checked,
    active,
    ignoreBusyId,
    onActivate,
    onSelect,
    onOpenFocus,
    onOpenResolve,
    onOpenImage,
    onIgnore,
  } = props;

  const noteId = item.note_id ?? 0;
  const label = getNoteLabel({ ...item, ...(note ?? {}), id: noteId });
  const metaSource = getSourceLabel(item, note);
  const metaTime = formatShortDate(note?.created_at ?? "");
  const meta = [metaSource, metaTime].filter(Boolean).join(" В· ");
  const suggestionTag = getSuggestionTag(item, note);
  const hasSuggestion = Boolean(suggestionTag) && hasHardSignal(item, note);
  const statusLabel = hasSuggestion ? `в†’ ${suggestionTag}` : "Р‘РµР· РїСЂР°РІРёР»Р°";
  const visual = getNoteVisual(item, note);
  const showThumb = mode !== "focus" && visual.kind === "image";
  const isIgnored = !!item.ignored;
  const isProcessing = note?.content_status === "processing";
  const ignoreBusy = ignoreBusyId === noteId;
  const canIgnore = !!noteId && !ignoreBusyId;
  const isSelectionMode = hasSelection;
  const isQueueMode = mode !== "focus" && !isSelectionMode;
  const isAudio = visual.kind === "audio";

  return (
    <div
      className="manualItem py-1"
      data-testid={`manual-item-${noteId}`}
      onClick={() => {
        onActivate(noteId);
        if (isSelectionMode && selectedIds.length > 1 && selectedIds.includes(noteId)) {
          onOpenFocus(item);
        }
      }}
    >
      <div
        className={`${isQueueMode ? "fileCard" : "fileRow"}${active ? " fileActive" : ""}`}
        data-testid={isQueueMode ? "file-card" : "file-row"}
      >
        <Checkbox
          checked={checked}
          data-testid={`manual-item-checkbox-${noteId}`}
          onClick={(event) => event.stopPropagation()}
          onChange={(e) => onSelect(noteId, e.target.checked)}
        />
        <div className={isQueueMode ? "fileCardHeader" : "fileRowHeader"}>
          <FileVisual visual={visual} size={isQueueMode ? 56 : 36} showThumb={showThumb} />
          <div className="fileMain">
            {visual.kind === "image" ? (
              <button
                type="button"
                className="fileTitle text-left"
                data-testid={`inbox-label-${noteId}`}
                onClick={(event) => {
                  event.stopPropagation();
                  const src = getImageSrc(noteId);
                  onOpenImage(src, label);
                }}
              >
                {label}
              </button>
            ) : (
              <div className="fileTitle" data-testid={`inbox-label-${noteId}`}>
                {label}
              </div>
            )}
            {meta ? <div className="fileMeta">{meta}</div> : null}
            {isQueueMode ? (
              <>
                {isProcessing ? <div className="fileNotice muted">РРЅРґРµРєСЃРёСЂСѓРµС‚СЃСЏ...</div> : null}
                {hasSuggestion ? (
                  <div className="fileStatus" data-testid="file-status-suggestion">
                    РџСЂРµРґР»РѕР¶РµРЅРёРµ: {statusLabel}
                  </div>
                ) : (
                  <div className="fileStatus" data-testid="file-status-norule">
                    Р‘РµР· РїСЂР°РІРёР»Р°
                  </div>
                )}
                {!hasSuggestion ? (
                  <div className="fileHelper" data-testid="file-helper">
                    {HELPER_NO_RULE}
                  </div>
                ) : null}
                {item.needs_review ? <div className="fileNotice">РќСѓР¶РЅР° РїСЂРѕРІРµСЂРєР°</div> : null}
                {isIgnored ? <div className="fileNotice muted">РёРіРЅРѕСЂ</div> : null}
                {visual.kind === "image" ? (
                  <div className="mt-2" data-testid={`queue-image-preview-${noteId}`}>
                    <ImageViewer src={getImageSrc(noteId)} heightClass="h-24" />
                  </div>
                ) : null}
              </>
            ) : null}
          </div>
        </div>
        {isQueueMode ? (
          <div className="fileActions">
            {isAudio ? (
              <Button
                data-testid={`manual-listen-${noteId}`}
                variant="secondary"
                onClick={() => onOpenFocus(item)}
                disabled={!noteId}
                aria-label="РЎР»СѓС€Р°С‚СЊ"
              >
                РЎР»СѓС€Р°С‚СЊ
              </Button>
            ) : null}
            <Button
              data-testid={`manual-resolve-${noteId}`}
              onClick={() => (item.conflict_reason || item.needs_review ? onOpenResolve(item) : onOpenFocus(item))}
              disabled={!noteId}
            >
              Р Р°Р·РѕР±СЂР°С‚СЊ РІСЂСѓС‡РЅСѓСЋ
            </Button>
            <Button
              variant="secondary"
              data-testid={`manual-ignore-${noteId}`}
              onClick={() => void onIgnore(item, !isIgnored)}
              disabled={!canIgnore || ignoreBusy}
            >
              {isIgnored ? "Р’РµСЂРЅСѓС‚СЊ" : "РРіРЅРѕСЂ"}
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
