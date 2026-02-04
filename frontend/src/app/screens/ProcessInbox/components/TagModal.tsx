import { Button, Input } from "../../../../ui/primitives";
import Modal from "../../../components/Modal";

type TagModalProps = {
  open: boolean;
  value: string;
  busy: boolean;
  disableApply: boolean;
  onChange: (value: string) => void;
  onClose: () => void;
  onApply: () => void;
};

export default function TagModal({
  open,
  value,
  busy,
  disableApply,
  onChange,
  onClose,
  onApply,
}: TagModalProps) {
  if (!open) return null;
  return (
    <Modal open={open} onClose={onClose} align="top" testId="manual-tag-modal">
      <div className="font-bold mb-2">Добавить тег</div>
      <Input
        data-testid="manual-tag-input"
        placeholder="#tag"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <div className="row mt-3">
        <Button data-testid="manual-tag-cancel" className="flex-1" onClick={onClose} disabled={busy}>
          Отмена
        </Button>
        <Button
          data-testid="manual-tag-apply"
          variant="primary"
          className="flex-1"
          onClick={onApply}
          disabled={busy || disableApply}
        >
          Добавить
        </Button>
      </div>
    </Modal>
  );
}
