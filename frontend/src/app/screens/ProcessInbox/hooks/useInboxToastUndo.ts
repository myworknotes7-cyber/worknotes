import { useCallback, useState } from "react";

export default function useInboxToastUndo(params: {
  formatErrorMessage: (err: any, fallback: string) => string;
  undoErrorFallback: string;
}) {
  const { formatErrorMessage, undoErrorFallback } = params;
  const [undoAction, setUndoAction] = useState<null | (() => Promise<void>)>(null);
  const [undoBusy, setUndoBusy] = useState(false);
  const [toastOpen, setToastOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState("");

  const showToast = useCallback(
    (message: string, undo?: (() => Promise<void>) | null) => {
      setToastMsg(message);
      setToastOpen(true);
      setUndoAction(undo ? () => undo : null);
    },
    []
  );

  const runUndo = useCallback(async () => {
    if (!undoAction || undoBusy) return;
    const action = undoAction;
    setUndoBusy(true);
    setUndoAction(null);
    try {
      await action();
    } catch (e: any) {
      showToast(formatErrorMessage(e, undoErrorFallback));
    } finally {
      setUndoBusy(false);
    }
  }, [formatErrorMessage, showToast, undoAction, undoBusy, undoErrorFallback]);

  return {
    toastOpen,
    setToastOpen,
    toastMsg,
    showToast,
    runUndo,
    undoBusy,
    canUndo: !!undoAction,
  };
}
