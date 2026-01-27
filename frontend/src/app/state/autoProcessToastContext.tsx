import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import AutoProcessToast from "../components/AutoProcessToast";

type AutoProcessToastState = {
  processedCount?: number;
  failedCount?: number;
};

type AutoProcessToastContextValue = {
  toast: AutoProcessToastState | null;
  showToast: (next: AutoProcessToastState) => void;
  clearToast: () => void;
};

const AutoProcessToastContext = createContext<AutoProcessToastContextValue | null>(null);

export function AutoProcessToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<AutoProcessToastState | null>(null);

  const value = useMemo(
    () => ({
      toast,
      showToast: (next: AutoProcessToastState) => setToast(next),
      clearToast: () => setToast(null),
    }),
    [toast]
  );

  return (
    <AutoProcessToastContext.Provider value={value}>
      {children}
      {toast ? (
        <AutoProcessToast
          processedCount={toast.processedCount}
          failedCount={toast.failedCount}
          onClose={() => setToast(null)}
        />
      ) : null}
    </AutoProcessToastContext.Provider>
  );
}

export function useAutoProcessToast() {
  const ctx = useContext(AutoProcessToastContext);
  if (!ctx) {
    throw new Error("useAutoProcessToast must be used within AutoProcessToastProvider");
  }
  return ctx;
}
