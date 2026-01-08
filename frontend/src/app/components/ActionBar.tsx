export default function ActionBar(props: {
  onTag: () => void;
  onPin: () => void;
  onArchive: () => void;
  onDelete: () => void;
  busy?: boolean;
}) {
  const disabled = !!props.busy;
  const btnStyle: React.CSSProperties = { flex: 1 };
  return (
    <div className="row">
      <button className="btn" style={btnStyle} onClick={props.onTag} disabled={disabled}>Тег</button>
      <button className="btn" style={btnStyle} onClick={props.onPin} disabled={disabled}>Pin</button>
      <button className="btn" style={btnStyle} onClick={props.onArchive} disabled={disabled}>Архив</button>
      <button className="btn" style={btnStyle} onClick={props.onDelete} disabled={disabled}>Удалить</button>
    </div>
  );
}
