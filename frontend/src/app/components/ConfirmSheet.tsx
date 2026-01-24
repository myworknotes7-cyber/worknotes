import { Button } from "../../ui/primitives";

export default function ConfirmSheet(props: {
  open: boolean;
  title: string;
  description?: string;
  confirmText: string;
  onCancel: () => void;
  onConfirm: () => void;
  testId?: string;
}) {
  if (!props.open) return null;

  const rootTestId = props.testId ? { "data-testid": props.testId } : {};
  const cancelTestId = props.testId ? `${props.testId}-cancel` : undefined;
  const confirmTestId = props.testId ? `${props.testId}-confirm` : undefined;

  return (
    <div className="sheetBackdrop" onClick={props.onCancel} role="dialog" aria-modal="true" {...rootTestId}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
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
          <Button variant="primary" style={{ flex: 1 }} onClick={props.onConfirm} data-testid={confirmTestId}>
            {props.confirmText}
          </Button>
        </div>
      </div>
    </div>
  );
}
