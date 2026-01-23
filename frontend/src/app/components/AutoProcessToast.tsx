import * as Toast from "@radix-ui/react-toast";
import { useEffect, useMemo, useState } from "react";

export type AutoSortResult = Record<string, number | undefined>;

type Props = {
  results: AutoSortResult;
  onUndo?: () => void;
  onView?: () => void;
  onClose?: () => void;
};

export default function AutoProcessToast({ results, onUndo, onView, onClose }: Props) {
  const [open, setOpen] = useState(true);

  useEffect(() => {
    setOpen(true);
  }, [results]);

  const summary = useMemo(() => {
    return Object.entries(results)
      .filter(([, count]) => typeof count === "number" && count > 0)
      .map(([label, count]) => `→ #${label}: ${count}`)
      .join("\n");
  }, [results]);

  return (
    <Toast.Provider swipeDirection="right">
      <Toast.Root
        open={open}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen);
          if (!nextOpen) {
            onClose?.();
          }
        }}
        className="wn-surface w-[360px] max-w-[92vw] p-4 text-white"
      >
        <Toast.Title className="text-sm font-semibold">✅ Авторазбор завершён</Toast.Title>
        <Toast.Description asChild>
          <pre className="mt-2 text-xs whitespace-pre-wrap text-white/80">
            {summary || "Нет новых изменений."}
          </pre>
        </Toast.Description>
        <div className="mt-3 flex flex-wrap gap-2">
          <button className="wn-btn-primary" type="button" onClick={onView}>
            Смотреть обработанные
          </button>
          {onUndo ? (
            <button className="wn-btn" type="button" onClick={onUndo}>
              Отменить
            </button>
          ) : null}
        </div>
      </Toast.Root>
      <Toast.Viewport className="fixed right-4 top-4 z-50 flex max-w-[100vw] flex-col gap-2 outline-none" />
    </Toast.Provider>
  );
}
