import { useNavigate } from "react-router-dom";
import { CheckCircledIcon, CheckIcon, Cross2Icon, ExclamationTriangleIcon } from "@radix-ui/react-icons";
import { Button } from "../../ui/primitives";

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
    <div
      className="fixed inset-0 z-50 pointer-events-none flex items-center justify-center"
      role="status"
      aria-live="polite"
      data-testid="auto-process-toast"
    >
      <div className="card-glass pointer-events-auto w-[420px] max-w-[92vw] px-4 py-3.5 flex flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <CheckCircledIcon width={18} height={18} className="text-[var(--muted)]" />
            Авторазбор завершён
          </div>
          <Button variant="ghost" size="sm" className="h-7 w-7 justify-center px-0" onClick={onClose} aria-label="Закрыть">
            <Cross2Icon width={16} height={16} />
          </Button>
        </div>

        {hasData ? (
          <div className="space-y-1 text-sm">
            {processedCount ? (
              <div className="flex items-center gap-2">
                <CheckIcon width={16} height={16} className="text-[var(--muted)]" />
                {processedCount} заметок обработано и покинули Входящие
              </div>
            ) : null}
            {failedCount ? (
              <div className="flex items-center gap-2 text-[var(--warn)]">
                <ExclamationTriangleIcon width={16} height={16} className="text-[var(--warn)]" />
                {failedCount} заметок не удалось обработать — требуют ручного разбора
              </div>
            ) : null}
          </div>
        ) : (
          <div className="text-sm text-[var(--muted)]">Авторазбор завершён. Нет новых изменений.</div>
        )}

        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={handleLibrary}>
            Смотреть обработанные
          </Button>
          <Button variant="secondary" onClick={handleManual}>
            Перейти в ручной разбор
          </Button>
        </div>
      </div>
    </div>
  );
}
