import { useEffect } from "react";

type Props = {
  open: boolean;
  message: string;
  onClose: () => void;
  onUndo?: () => void;
  undoLabel?: string;
  disableUndo?: boolean;
  secondaryLabel?: string;
  onSecondary?: () => void;
  ttlMs?: number;
};

export default function ToastUndo(props: Props) {
  useEffect(() => {
    if (!props.open) return;
    const t = setTimeout(() => props.onClose(), props.ttlMs ?? 4500);
    return () => clearTimeout(t);
  }, [props.open, props.ttlMs, props.onClose]);

  if (!props.open) return null;

  const showUndo = !!props.onUndo;
  const showSecondary = !!props.onSecondary && !!props.secondaryLabel;

  return (
    <div className="toast">
      <div style={{ fontSize: 13, flex: 1 }}>{props.message}</div>
      {showUndo || showSecondary ? (
        <div className="toastActions">
          {showUndo ? (
            <button className="toastBtn" onClick={props.onUndo} disabled={props.disableUndo}>
              {props.undoLabel ?? "Отменить"}
            </button>
          ) : null}
          {showSecondary ? (
            <button className="toastBtn" onClick={props.onSecondary}>
              {props.secondaryLabel}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
