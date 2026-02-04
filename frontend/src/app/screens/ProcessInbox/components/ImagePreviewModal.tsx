import { Cross2Icon } from "@radix-ui/react-icons";
import Modal from "../../../components/Modal";

type ImagePreviewModalProps = {
  open: boolean;
  src: string;
  title: string;
  onClose: () => void;
};

export default function ImagePreviewModal({ open, src, title, onClose }: ImagePreviewModalProps) {
  if (!open) return null;
  return (
    <Modal open={open} onClose={onClose} align="center" testId="image-viewer-modal">
      <div className="row items-center justify-between mb-2">
        <div className="font-semibold truncate">{title || "Без названия"}</div>
        <button
          type="button"
          onClick={onClose}
          className="h-7 w-7 inline-flex items-center justify-center rounded-full border border-[var(--border)]"
        >
          <Cross2Icon width={14} height={14} className="text-[var(--text)]" />
        </button>
      </div>
      <div className="rounded border border-[var(--border)] bg-[var(--surface)] p-2">
        <img src={src} alt="" className="w-full max-h-[70vh] object-contain" />
      </div>
      <div className="row mt-3">
        <a href={src} target="_blank" rel="noreferrer" className="small muted underline">
          Открыть/скачать
        </a>
      </div>
    </Modal>
  );
}
