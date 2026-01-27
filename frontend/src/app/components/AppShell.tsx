import React, { useCallback, useEffect } from "react";
import { useNavigate } from "react-router-dom";

import { Button } from "../../ui/primitives";

type Props = {
  title: string;
  right?: React.ReactNode;
  children: React.ReactNode;
  /** Show a visual "Back" button and enable Telegram WebApp BackButton for this screen. */
  back?: boolean;
  /** Where to go if there is no history entry to go back to (e.g., direct open). */
  backFallback?: string;
  /** Optional override for back action (e.g., close modal). */
  onBack?: () => void;
};

export default function AppShell(props: Props) {
  const nav = useNavigate();

  const goBack = useCallback(() => {
    if (props.onBack) return props.onBack();

    // React Router (incl. HashRouter) typically stores navigation index in history.state.idx.
    const idx = (window.history.state as any)?.idx;
    const canGoBack = typeof idx === "number" ? idx > 0 : window.history.length > 1;

    if (canGoBack) nav(-1);
    else nav(props.backFallback ?? "/", { replace: true });
  }, [nav, props.onBack, props.backFallback]);

  // Telegram WebApp native BackButton (2nd-level back).
  useEffect(() => {
    const tg = (window as any)?.Telegram?.WebApp;
    const bb = tg?.BackButton;
    if (!bb) return;

    if (!props.back) {
      try {
        bb.hide();
      } catch {
        /* no-op */
      }
      return;
    }

    const handler = () => goBack();
    try {
      bb.show();
      bb.onClick(handler);
    } catch {
      // no-op
    }

    return () => {
      try {
        bb.offClick(handler);
        bb.hide();
      } catch {
        // no-op
      }
    };
  }, [props.back, goBack]);

  return (
    <div className="app-shell">
      <div className="mx-auto max-w-[560px] px-4 pt-[calc(16px+env(safe-area-inset-top))] pb-[calc(16px+env(safe-area-inset-bottom))]">
        <div className="mb-3 grid grid-cols-[auto_1fr_auto] items-center gap-2.5">
          <div className="flex items-center gap-2.5">
            {props.back ? (
              <Button
                variant="ghost"
                onClick={goBack}
                aria-label="Назад"
                title="Назад"
                className="h-9 w-10 justify-center px-0"
                // Make icon buttons visually lighter even if base .btn has border/shadow.
                style={{ border: "none", boxShadow: "none" }}
              >
                ←
              </Button>
            ) : null}
          </div>

          <h1 className="m-0 truncate text-center text-xl font-bold">{props.title}</h1>

          <div className="flex items-center justify-end gap-2.5">{props.right}</div>
        </div>

        {props.children}
      </div>
    </div>
  );
}
