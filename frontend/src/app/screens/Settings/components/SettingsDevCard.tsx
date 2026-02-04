import { Button, Card } from "../../../../ui/primitives";

type SettingsDevCardProps = {
  devBusy: boolean;
  devMsg: string;
  onSeed: () => void;
};

export default function SettingsDevCard({ devBusy, devMsg, onSeed }: SettingsDevCardProps) {
  return (
    <Card className="p-4">
      <div className="font-bold">DEV</div>
      <div className="small mt-1.5">Заполнение тестовыми данными для разработки.</div>
      <Button variant="primary" disabled={devBusy} onClick={onSeed}>
        DEV: заполнить тестовыми данными (reset)
      </Button>
      {devMsg ? <div className="small mt-2">{devMsg}</div> : null}
    </Card>
  );
}
