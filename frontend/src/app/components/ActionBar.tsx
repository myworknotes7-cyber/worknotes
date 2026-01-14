import type { CSSProperties } from "react";
import { Button } from "../../ui/primitives";

export default function ActionBar(props: {
  onTag: () => void;
  onPin: () => void;
  onArchive: () => void;
  onDelete: () => void;
  busy?: boolean;
}) {
  const disabled = !!props.busy;
  const btnStyle: CSSProperties = { flex: 1 };

  return (
    <div className="row">
      <Button variant="secondary" style={btnStyle} onClick={props.onTag} disabled={disabled}>
        Тег
      </Button>
      <Button variant="secondary" style={btnStyle} onClick={props.onPin} disabled={disabled}>
        Pin
      </Button>
      <Button variant="secondary" style={btnStyle} onClick={props.onArchive} disabled={disabled}>
        Архив
      </Button>
      <Button variant="secondary" style={btnStyle} onClick={props.onDelete} disabled={disabled}>
        Удалить
      </Button>
    </div>
  );
}
