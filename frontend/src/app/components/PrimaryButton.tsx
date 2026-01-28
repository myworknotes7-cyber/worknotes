import { Button } from "../../ui/primitives";

export default function PrimaryButton(props: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <Button className="w-full" variant="primary" onClick={props.onClick} disabled={props.disabled}>
      {props.children}
    </Button>
  );
}
