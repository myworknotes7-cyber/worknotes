export default function Toggle(props: { value: boolean; onChange: (v: boolean) => void }) {
  const cls = props.value ? "toggle toggleOn" : "toggle";
  return (
    <button className={cls} onClick={() => props.onChange(!props.value)} aria-label="toggle">
      <div className="toggleKnob" />
    </button>
  );
}
