export default function Toggle(props: { value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const cls = props.value ? "toggle toggleOn" : "toggle";
  const disabled = !!props.disabled;
  const knobCls = props.value ? "toggleKnob translate-x-[20px]" : "toggleKnob";

  return (
    <button
      type="button"
      className={cls}
      onClick={() => !disabled && props.onChange(!props.value)}
      aria-label="toggle"
      role="switch"
      aria-checked={props.value}
      disabled={disabled}
    >
      <div className={knobCls} />
    </button>
  );
}
