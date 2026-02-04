import { Button } from "../../../../ui/primitives";

type SettingsDangerZoneProps = {
  confirm: boolean;
  onOpenConfirm: () => void;
};

const DELETE_ALL_LABEL = "\u0423\u0434\u0430\u043b\u0438\u0442\u044c \u0432\u0441\u0435 \u0434\u0430\u043d\u043d\u044b\u0435";
const DELETE_ALL_HELP = "\u0423\u0434\u0430\u043b\u044f\u0435\u0442 \u0432\u0441\u0435 \u0437\u0430\u043c\u0435\u0442\u043a\u0438 \u0438 \u0442\u0435\u0433\u0438. \u041f\u0440\u0430\u0432\u0438\u043b\u0430 \u0434\u043e\u043c\u0435\u043d\u043e\u0432, \u0430\u0432\u0442\u043e\u0440\u0430\u0437\u0431\u043e\u0440 \u0438 \u043f\u043e\u0434\u043f\u0438\u0441\u043a\u0430/\u0431\u0438\u043b\u043b\u0438\u043d\u0433 \u043d\u0435 \u0442\u0440\u043e\u0433\u0430\u044e\u0442\u0441\u044f.";

export default function SettingsDangerZone({ confirm, onOpenConfirm }: SettingsDangerZoneProps) {
  return (
    <>
      <Button variant="danger" onClick={onOpenConfirm} hidden={confirm}>
        {DELETE_ALL_LABEL}
      </Button>
      <div className="small" hidden={confirm}>
        {DELETE_ALL_HELP}
      </div>
    </>
  );
}
