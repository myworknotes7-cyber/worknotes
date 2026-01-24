import React, { useEffect, useMemo, useRef, useState } from "react";

type SideSheetVariant = "right" | "bottom";

type SideSheetProps = {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  variant?: SideSheetVariant;
  header?: React.ReactNode;
  testId?: string;
  closeLabel?: string;
  closeTestId?: string;
  ariaBusy?: boolean;
};

export default function SideSheet(props: SideSheetProps) {
  const { isOpen, onClose, title, children, variant, header, testId, closeLabel, closeTestId, ariaBusy } = props;
  const [isMobile, setIsMobile] = useState(false);
  const touchStartY = useRef<number | null>(null);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 640px)");
    const handle = () => setIsMobile(mq.matches);
    handle();
    mq.addEventListener("change", handle);
    return () => mq.removeEventListener("change", handle);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isOpen]);

  const effectiveVariant: SideSheetVariant = variant ?? (isMobile ? "bottom" : "right");

  const panelClass = useMemo(() => {
    return effectiveVariant === "bottom" ? "sideSheetPanel sideSheetBottom" : "sideSheetPanel sideSheetRight";
  }, [effectiveVariant]);

  const overlayClass = useMemo(() => {
    return effectiveVariant === "bottom" ? "sideSheetOverlay sideSheetOverlayBottom" : "sideSheetOverlay";
  }, [effectiveVariant]);

  function handleTouchStart(event: React.TouchEvent) {
    if (effectiveVariant !== "bottom") return;
    touchStartY.current = event.touches[0]?.clientY ?? null;
  }

  function handleTouchMove(event: React.TouchEvent) {
    if (effectiveVariant !== "bottom") return;
    if (touchStartY.current == null) return;
    const currentY = event.touches[0]?.clientY ?? touchStartY.current;
    const delta = currentY - touchStartY.current;
    if (delta > 80) {
      touchStartY.current = null;
      onClose();
    }
  }

  if (!isOpen) return null;

  return (
    <div
      className={overlayClass}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-busy={ariaBusy ? "true" : undefined}
      data-testid={testId}
    >
      <div
        className={panelClass}
        onClick={(e) => e.stopPropagation()}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
      >
        <div className="sideSheetHeader">
          <div className="sideSheetTitle">{header ?? title}</div>
          <button
            type="button"
            className="sideSheetClose"
            onClick={onClose}
            aria-label={closeLabel ?? "Закрыть"}
            data-testid={closeTestId}
          >
            X
          </button>
        </div>
        <div className="sideSheetBody">{children}</div>
      </div>
    </div>
  );
}
