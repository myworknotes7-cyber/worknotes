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
    return effectiveVariant === "bottom"
      ? "h-[90vh] w-full rounded-t-[18px] rounded-b-none border-t border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow)] animate-[sideSheetInBottom_200ms_ease] p-[14px] pb-[calc(14px+env(safe-area-inset-bottom))] flex flex-col"
      : "h-full w-[360px] max-w-full rounded-l-[18px] border-l border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow)] animate-[sideSheetInRight_200ms_ease] p-[14px] pb-[calc(14px+env(safe-area-inset-bottom))] flex flex-col";
  }, [effectiveVariant]);

  const overlayClass = useMemo(() => {
    return effectiveVariant === "bottom"
      ? "fixed inset-0 z-[60] flex items-end justify-center bg-black/25 backdrop-blur-[10px] animate-[sideSheetFade_160ms_ease]"
      : "fixed inset-0 z-[60] flex items-stretch justify-end bg-black/25 backdrop-blur-[10px] animate-[sideSheetFade_160ms_ease]";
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
        <div className="mb-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[15px] font-bold">{header ?? title}</div>
          <button
            type="button"
            className="h-8 w-8 rounded-full text-[16px] text-[var(--text)] hover:bg-[var(--surface2)]"
            onClick={onClose}
            aria-label={closeLabel ?? "Закрыть"}
            data-testid={closeTestId}
          >
            X
          </button>
        </div>
        <div className="flex-1 overflow-auto pr-0.5">{children}</div>
      </div>
    </div>
  );
}
