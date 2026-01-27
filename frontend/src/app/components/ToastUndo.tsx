import { useEffect } from "react";
import { Button } from "../../ui/primitives";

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
    <div className="toast" role="status" aria-live="polite" data-testid="toast">
      <div className="text-sm" style={{ flex: 1 }}>{props.message}</div>

      {showUndo || showSecondary ? (
        <div className="toastActions">
          {showUndo ? (
            <Button
              variant="ghost"
              className="toastBtn"
              style={{ border: "none", boxShadow: "none" }}
              onClick={props.onUndo}
              disabled={props.disableUndo}
              data-testid="toast-undo"
            >
              {props.undoLabel ?? "Отменить"}
            </Button>
          ) : null}
          {showSecondary ? (
            <Button
              variant="ghost"
              className="toastBtn"
              style={{ border: "none", boxShadow: "none" }}
              onClick={props.onSecondary}
              data-testid="toast-secondary"
            >
              {props.secondaryLabel}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
