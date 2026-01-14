import { Button } from "../../ui/primitives";

export default function ConfirmSheet(props: {
  open: boolean;
  title: string;
  confirmText: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (!props.open) return null;

  return (
    <div className="sheetBackdrop" onClick={props.onCancel} role="dialog" aria-modal="true">
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div style={{ fontWeight: 800, marginBottom: 8 }}>{props.title}</div>

        <div className="row" style={{ marginTop: 12 }}>
          <Button style={{ flex: 1 }} onClick={props.onCancel}>
            Отмена
          </Button>
          <Button variant="primary" style={{ flex: 1 }} onClick={props.onConfirm}>
            {props.confirmText}
          </Button>
        </div>
      </div>
    </div>
  );
}
