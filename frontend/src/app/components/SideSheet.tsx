import React, { useEffect, useMemo, useRef, useState } from "react";
import { Cross2Icon } from "@radix-ui/react-icons";
import { Button } from "../../ui/primitives";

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
    const mq = window.matchMedia("(max-width: 767px)");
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

  const effectiveVariant: SideSheetVariant = isMobile ? "bottom" : (variant ?? "right");

  const panelClass = useMemo(() => {
    return effectiveVariant === "bottom"
      ? "bottom-sheet"
      : "inspector";
  }, [effectiveVariant]);

  const overlayClass = useMemo(() => {
    return effectiveVariant === "bottom"
      ? "sheetBackdrop flex items-end justify-center animate-[sideSheetFade_160ms_ease]"
      : "sheetBackdrop flex items-stretch justify-end animate-[sideSheetFade_160ms_ease]";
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
        {effectiveVariant === "bottom" ? (
          <div className="mb-2 flex justify-center">
            <div className="h-1.5 w-12 rounded-full bg-[var(--muted2)] opacity-70" />
          </div>
        ) : null}
        <div className="mb-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[15px] font-bold">{header ?? title}</div>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 w-8 justify-center px-0"
            onClick={onClose}
            aria-label={closeLabel ?? "Закрыть"}
            data-testid={closeTestId}
          >
            <Cross2Icon width={18} height={18} />
          </Button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain pr-0.5">{children}</div>
      </div>
    </div>
  );
}
