export default function ProgressPill(props: { remaining: number; position?: string }) {
  return (
    <div className="row" style={{ justifyContent: "space-between" }}>
      <div className="pill"><b>Осталось:</b> {props.remaining}</div>
      <div className="pill">{props.position || ""}</div>
    </div>
  );
}
