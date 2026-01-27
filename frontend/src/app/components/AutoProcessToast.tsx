import { useNavigate } from "react-router-dom";
import { X } from "lucide-react";

type Props = {
  processedCount?: number;
  failedCount?: number;
  onClose: () => void;
};

export default function AutoProcessToast({ processedCount, failedCount, onClose }: Props) {
  const nav = useNavigate();

  const hasData = Boolean((processedCount ?? 0) > 0 || (failedCount ?? 0) > 0);

  function handleLibrary() {
    nav("/box/all?q=updated:today");
    onClose();
  }

  function handleManual() {
    nav("/process");
    onClose();
  }

  return (
    <div className="toast" role="status" aria-live="polite" data-testid="auto-process-toast">
      <div className="flex-1">
        <div className="flex items-start justify-between gap-3">
          <div className="text-sm font-semibold">? Авторазбор завершён</div>
          <button className="btnGhost h-7 w-7 justify-center px-0" onClick={onClose} aria-label="Закрыть">
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        {hasData ? (
          <div className="mt-2 space-y-1 text-sm">
            {processedCount ? (
              <div>? {processedCount} заметок обработано и покинули Входящие</div>
            ) : null}
            {failedCount ? (
              <div className="text-[var(--warn)]">
                ? {failedCount} заметок не удалось обработать — требуют ручного разбора
              </div>
            ) : null}
          </div>
        ) : (
          <div className="mt-2 text-sm text-[var(--muted)]">Авторазбор завершён. Нет новых изменений.</div>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <button className="btnPrimary" type="button" onClick={handleLibrary}>
          Смотреть обработанные
        </button>
        <button className="btnSecondary" type="button" onClick={handleManual}>
          Перейти в ручной разбор
        </button>
      </div>
    </div>
  );
}
