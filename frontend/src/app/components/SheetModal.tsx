import { Button } from "../../ui/primitives";
import { cn } from "../../ui/utils/cn";

type SheetModalProps = {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  align?: "bottom" | "top" | "center";
  title?: string;
  showClose?: boolean;
  testId?: string;
  contentClassName?: string;
};

export default function SheetModal({
  open,
  onClose,
  children,
  align = "bottom",
  title,
  showClose = false,
  testId,
  contentClassName,
}: SheetModalProps) {
  if (!open) return null;

  const backdropClass = cn(
    "sheetBackdrop",
    align === "top" ? "sheetBackdropTop" : null,
    align === "center" ? "items-center py-6" : null
  );

  const sheetClass = cn(
    "sheet",
    align === "center" ? "rounded-[18px]" : null,
    contentClassName
  );

  return (
    <div
      className={backdropClass}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      data-testid={testId}
    >
      <div className={sheetClass} onClick={(e) => e.stopPropagation()}>
        {title ? (
          <div className="row items-center justify-between mb-2">
            <div className="wn-title">{title}</div>
            {showClose ? (
              <Button variant="ghost" className="h-9 w-10 justify-center px-0" onClick={onClose}>
                ×
              </Button>
            ) : null}
          </div>
        ) : null}
        {children}
      </div>
    </div>
  );
}
