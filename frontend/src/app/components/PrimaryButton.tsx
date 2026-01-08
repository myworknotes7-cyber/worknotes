export default function PrimaryButton(props: { children: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button className={"btn btnPrimary"} onClick={props.onClick} disabled={props.disabled} style={{ width: "100%", opacity: props.disabled ? 0.6 : 1 }}>
      {props.children}
    </button>
  );
}
