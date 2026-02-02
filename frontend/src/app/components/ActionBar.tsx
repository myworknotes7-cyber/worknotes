import { Button } from "../../ui/primitives";

export default function ActionBar(props: {
  onTag: () => void;
  onPin: () => void;
  onArchive: () => void;
  onDelete: () => void;
  busy?: boolean;
}) {
  const disabled = !!props.busy;
  return (
    <div className="row gap-2">
      <Button variant="secondary" className="flex-1" onClick={props.onTag} disabled={disabled}>
        Тег
      </Button>
      <Button variant="secondary" className="flex-1" onClick={props.onPin} disabled={disabled}>
        Pin
      </Button>
      <Button variant="secondary" className="flex-1" onClick={props.onArchive} disabled={disabled}>
        Архив
      </Button>
      <Button variant="secondary" className="flex-1" onClick={props.onDelete} disabled={disabled}>
        Удалить
      </Button>
    </div>
  );
}
