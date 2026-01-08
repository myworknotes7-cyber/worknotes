export default function ConfirmSheet(props: {
  open: boolean;
  title: string;
  confirmText: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (!props.open) return null;
  return (
    <div className="sheetBackdrop" onClick={props.onCancel}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div style={{ fontWeight: 700, marginBottom: 8 }}>{props.title}</div>
        <div className="row" style={{ marginTop: 12 }}>
          <button className="btn" style={{ flex: 1 }} onClick={props.onCancel}>Отмена</button>
          <button className="btn btnPrimary" style={{ flex: 1 }} onClick={props.onConfirm}>{props.confirmText}</button>
        </div>
      </div>
    </div>
  );
}
