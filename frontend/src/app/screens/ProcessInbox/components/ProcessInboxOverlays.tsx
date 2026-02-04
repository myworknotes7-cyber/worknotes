import type React from "react";
import ConfirmSheet from "../../../components/ConfirmSheet";
import ToastUndo from "../../../components/ToastUndo";
import ConfirmDeleteModal from "./ConfirmDeleteModal";
import CreateRuleModal from "./CreateRuleModal";
import ImagePreviewModal from "./ImagePreviewModal";
import InboxResolveModal from "./InboxResolveModal";
import TagModal from "./TagModal";

type ProcessInboxOverlaysProps = {
  resolveModalProps: React.ComponentProps<typeof InboxResolveModal>;
  ruleSuggestion: { domain?: string } | null;
  onCancelRuleSuggestion: () => void;
  onConfirmRuleSuggestion: () => void;
  createRuleModalProps: React.ComponentProps<typeof CreateRuleModal>;
  confirmDelete: { open: boolean; noteIds: number[] };
  actionBusy: boolean;
  onCloseConfirmDelete: () => void;
  onConfirmDelete: () => void;
  confirmIgnore: { open: boolean; noteIds: number[] };
  confirmArchive: { open: boolean; noteIds: number[] };
  onCloseConfirmIgnore: () => void;
  onConfirmIgnore: () => void;
  onCloseConfirmArchive: () => void;
  onConfirmArchive: () => void;
  imageModal: { open: boolean; src: string; title: string };
  onCloseImageModal: () => void;
  tagModal: { open: boolean; noteIds: number[] };
  tagValue: string;
  onTagChange: (value: string) => void;
  onCloseTagModal: () => void;
  onApplyTag: () => void;
  disableTagApply: boolean;
  toastOpen: boolean;
  toastMsg: string;
  onCloseToast: () => void;
  onUndo: (() => void) | undefined;
  undoLabel: string;
  disableUndo: boolean;
};

export default function ProcessInboxOverlays({
  resolveModalProps,
  ruleSuggestion,
  onCancelRuleSuggestion,
  onConfirmRuleSuggestion,
  createRuleModalProps,
  confirmDelete,
  actionBusy,
  onCloseConfirmDelete,
  onConfirmDelete,
  confirmIgnore,
  confirmArchive,
  onCloseConfirmIgnore,
  onConfirmIgnore,
  onCloseConfirmArchive,
  onConfirmArchive,
  imageModal,
  onCloseImageModal,
  tagModal,
  tagValue,
  onTagChange,
  onCloseTagModal,
  onApplyTag,
  disableTagApply,
  toastOpen,
  toastMsg,
  onCloseToast,
  onUndo,
  undoLabel,
  disableUndo,
}: ProcessInboxOverlaysProps) {
  return (
    <>
      <InboxResolveModal {...resolveModalProps} />
      <ConfirmSheet
        open={!!ruleSuggestion}
        title={
          ruleSuggestion?.domain
            ? `Добавить правило для ${ruleSuggestion.domain}?`
            : "Добавить правило?"
        }
        confirmText="Создать правило"
        testId="rule-suggestion"
        onCancel={onCancelRuleSuggestion}
        onConfirm={onConfirmRuleSuggestion}
      />
      <CreateRuleModal {...createRuleModalProps} />
      <ConfirmDeleteModal
        open={confirmDelete.open}
        noteCount={confirmDelete.noteIds.length}
        busy={actionBusy}
        onClose={onCloseConfirmDelete}
        onConfirm={onConfirmDelete}
      />
      <ConfirmSheet
        open={confirmIgnore.open}
        title="Игнорировать выбранные файлы?"
        description="Действие будет применено ко всем выбранным файлам"
        confirmText="Игнорировать"
        testId="manual-confirm-ignore"
        onCancel={onCloseConfirmIgnore}
        onConfirm={onConfirmIgnore}
      />
      <ConfirmSheet
        open={confirmArchive.open}
        title={
          confirmArchive.noteIds.length > 1
            ? `Отправить в архив ${confirmArchive.noteIds.length} заметок?`
            : "Отправить в архив эту заметку?"
        }
        confirmText="В архив"
        testId="manual-confirm-archive"
        onCancel={onCloseConfirmArchive}
        onConfirm={onConfirmArchive}
      />
      <ImagePreviewModal
        open={imageModal.open}
        src={imageModal.src}
        title={imageModal.title}
        onClose={onCloseImageModal}
      />
      <TagModal
        open={tagModal.open}
        value={tagValue}
        busy={actionBusy}
        disableApply={disableTagApply}
        onChange={onTagChange}
        onClose={onCloseTagModal}
        onApply={onApplyTag}
      />
      <ToastUndo
        open={toastOpen}
        message={toastMsg}
        onClose={onCloseToast}
        onUndo={onUndo}
        undoLabel={undoLabel}
        disableUndo={disableUndo}
      />
    </>
  );
}
