import { Button } from "../../ui/primitives";
import SheetModal from "./SheetModal";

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
    <SheetModal open={props.open} onClose={props.onCancel} testId={rootTestId["data-testid"]}>
      <div className="font-bold mb-2">{props.title}</div>
      {props.description ? (
        <div className="small mb-3">
          {props.description}
        </div>
      ) : null}

      <div className="row mt-3">
        <Button className="flex-1" onClick={props.onCancel} data-testid={cancelTestId}>
          РћС‚РјРµРЅР°
        </Button>
        <Button className="flex-1" variant={confirmVariant} onClick={props.onConfirm} data-testid={confirmTestId}>
          {props.confirmText}
        </Button>
      </div>
    </SheetModal>
  );
}
