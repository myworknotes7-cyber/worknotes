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
      <div className="small mt-1.5">Р—Р°РїРѕР»РЅРµРЅРёРµ С‚РµСЃС‚РѕРІС‹РјРё РґР°РЅРЅС‹РјРё РґР»СЏ СЂР°Р·СЂР°Р±РѕС‚РєРё.</div>
      <Button variant="primary" disabled={devBusy} onClick={onSeed}>
        DEV: Р·Р°РїРѕР»РЅРёС‚СЊ С‚РµСЃС‚РѕРІС‹РјРё РґР°РЅРЅС‹РјРё (reset)
      </Button>
      {devMsg ? <div className="small mt-2">{devMsg}</div> : null}
    </Card>
  );
}
