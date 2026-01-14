import { Button } from "../../ui/primitives";

export default function PrimaryButton(props: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <Button variant="primary" onClick={props.onClick} disabled={props.disabled} style={{ width: "100%" }}>
      {props.children}
    </Button>
  );
}
