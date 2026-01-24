import { useNavigate } from "react-router-dom";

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
    <div className="fixed inset-0 z-50 pointer-events-none">
      <div className="pointer-events-auto absolute left-1/2 top-1/2 w-[360px] max-w-[92vw] -translate-x-1/2 -translate-y-1/2 rounded-lg bg-black/70 p-5 text-white shadow-xl backdrop-blur-lg">
        <div className="flex items-start justify-between gap-4">
          <div className="text-sm font-semibold">✅ Авторазбор завершён</div>
          <button className="text-white/60 hover:text-white" onClick={onClose} aria-label="Закрыть">
            ×
          </button>
        </div>

        {hasData ? (
          <div className="mt-3 space-y-1 text-sm">
            {processedCount ? (
              <div>✔ {processedCount} заметок обработано и покинули Входящие</div>
            ) : null}
            {failedCount ? (
              <div className="text-yellow-300">
                ❌ {failedCount} заметок не удалось обработать — требуют ручного разбора
              </div>
            ) : null}
          </div>
        ) : (
          <div className="mt-3 text-sm text-white/70">Авторазбор завершён. Нет новых изменений.</div>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          <button className="wn-btn-primary" type="button" onClick={handleLibrary}>
            Смотреть обработанные
          </button>
          <button className="wn-btn" type="button" onClick={handleManual}>
            Перейти в ручной разбор
          </button>
        </div>
      </div>
    </div>
  );
}
