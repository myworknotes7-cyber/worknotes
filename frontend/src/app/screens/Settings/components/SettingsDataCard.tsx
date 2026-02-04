import { Button, Card } from "../../../../ui/primitives";

type SettingsDataCardProps = {
  purged: string;
  onPurge: () => void;
};

const DATA_TITLE = "\u0414\u0430\u043d\u043d\u044b\u0435";
const DATA_DESC = "\u0412 MVP \u00ab\u0423\u0434\u0430\u043b\u0438\u0442\u044c\u00bb \u043e\u0442\u043f\u0440\u0430\u0432\u043b\u044f\u0435\u0442 \u0432 \u043a\u043e\u0440\u0437\u0438\u043d\u0443 (\u0447\u0442\u043e\u0431\u044b \u043c\u043e\u0436\u043d\u043e \u0431\u044b\u043b\u043e \u043e\u0442\u043c\u0435\u043d\u0438\u0442\u044c). \u0417\u0434\u0435\u0441\u044c \u043c\u043e\u0436\u043d\u043e \u043e\u0447\u0438\u0441\u0442\u0438\u0442\u044c \u043a\u043e\u0440\u0437\u0438\u043d\u0443 \u043f\u043e\u043b\u043d\u043e\u0441\u0442\u044c\u044e.";
const PURGE_LABEL = "\u041e\u0447\u0438\u0441\u0442\u0438\u0442\u044c \u043a\u043e\u0440\u0437\u0438\u043d\u0443";

export default function SettingsDataCard({ purged, onPurge }: SettingsDataCardProps) {
  return (
    <Card className="p-4">
      <div className="font-bold">{DATA_TITLE}</div>
      <div className="small mt-1.5">
        {DATA_DESC}
      </div>
      <Button variant="danger" onClick={onPurge}>
        {PURGE_LABEL}
      </Button>
      {purged ? <div className="small">{purged}</div> : null}
    </Card>
  );
}
