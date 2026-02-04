import { Button } from "../../../../ui/primitives";
import Modal from "../../../components/Modal";

type ConfirmDeleteModalProps = {
  open: boolean;
  noteCount: number;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => void;
};

export default function ConfirmDeleteModal({
  open,
  noteCount,
  busy,
  onClose,
  onConfirm,
}: ConfirmDeleteModalProps) {
  if (!open) return null;
  return (
    <Modal open={open} onClose={onClose} align="top" testId="manual-confirm-delete">
      <div className="font-bold mb-2">
        {noteCount > 1 ? `Удалить ${noteCount} заметок?` : "Удалить эту заметку?"}
      </div>
      {noteCount > 1 ? (
        <div className="small mb-2">
          Заметки попадут в корзину и их можно будет восстановить.
        </div>
      ) : null}
      <div className="row mt-3">
        <Button data-testid="manual-confirm-delete-no" className="flex-1" onClick={onClose} disabled={busy}>
          Отмена
        </Button>
        <Button
          data-testid="manual-confirm-delete-yes"
          variant="primary"
          className="flex-1"
          onClick={onConfirm}
          disabled={busy}
        >
          Удалить
        </Button>
      </div>
    </Modal>
  );
}
