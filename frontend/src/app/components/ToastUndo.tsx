import { useEffect } from "react";

export default function ToastUndo(props: { open: boolean; message: string; onUndo: () => void; onClose: () => void; ttlMs?: number }) {
  useEffect(() => {
    if (!props.open) return;
    const t = setTimeout(() => props.onClose(), props.ttlMs ?? 4500);
    return () => clearTimeout(t);
  }, [props.open]);

  if (!props.open) return null;
  return (
    <div className="toast">
      <div style={{ fontSize: 13 }}>{props.message}</div>
      <button className="toastBtn" onClick={props.onUndo}>Отменить</button>
    </div>
  );
}
