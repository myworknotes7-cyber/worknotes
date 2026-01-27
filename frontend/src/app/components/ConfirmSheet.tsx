import { Button } from "../../ui/primitives";

export default function ConfirmSheet(props: {
  open: boolean;
  title: string;
  description?: string;
  confirmText: string;
  confirmVariant?: "primary" | "secondary" | "ghost" | "danger";
  onCancel: () => void;
  onConfirm: () => void;
  testId?: string;
}) {
  if (!props.open) return null;

  const rootTestId = props.testId ? { "data-testid": props.testId } : {};
  const cancelTestId = props.testId ? `${props.testId}-cancel` : undefined;
  const confirmTestId = props.testId ? `${props.testId}-confirm` : undefined;

  const confirmVariant = props.confirmVariant ?? "primary";

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/25 backdrop-blur-[10px]"
      onClick={props.onCancel}
      role="dialog"
      aria-modal="true"
      {...rootTestId}
    >
      <div
        className="w-full max-w-[560px] rounded-t-[18px] border border-[var(--border)] bg-[var(--surface)] p-[14px] pb-[calc(14px+env(safe-area-inset-bottom))] shadow-[var(--shadow)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ fontWeight: 800, marginBottom: 8 }}>{props.title}</div>
        {props.description ? (
          <div className="small" style={{ marginBottom: 12 }}>
            {props.description}
          </div>
        ) : null}

        <div className="row" style={{ marginTop: 12 }}>
          <Button style={{ flex: 1 }} onClick={props.onCancel} data-testid={cancelTestId}>
            Отмена
          </Button>
          <Button variant={confirmVariant} style={{ flex: 1 }} onClick={props.onConfirm} data-testid={confirmTestId}>
            {props.confirmText}
          </Button>
        </div>
      </div>
    </div>
  );
}
