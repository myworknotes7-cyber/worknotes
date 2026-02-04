import { Button, Card } from "../../../../ui/primitives";

type SettingsDataCardProps = {
  purged: string;
  onPurge: () => void;
};

export default function SettingsDataCard({ purged, onPurge }: SettingsDataCardProps) {
  return (
    <Card className="p-4">
      <div className="font-bold">Р”Р°РЅРЅС‹Рµ</div>
      <div className="small mt-1.5">
        Р’ MVP вЂњРЈРґР°Р»РёС‚СЊвЂќ РѕС‚РїСЂР°РІР»СЏРµС‚ РІ РєРѕСЂР·РёРЅСѓ (С‡С‚РѕР±С‹ РјРѕР¶РЅРѕ Р±С‹Р»Рѕ РѕС‚РјРµРЅРёС‚СЊ). Р—РґРµСЃСЊ РјРѕР¶РЅРѕ РѕС‡РёСЃС‚РёС‚СЊ РєРѕСЂР·РёРЅСѓ РїРѕР»РЅРѕСЃС‚СЊСЋ.
      </div>
      <Button variant="danger" onClick={onPurge}>
        РћС‡РёСЃС‚РёС‚СЊ РєРѕСЂР·РёРЅСѓ
      </Button>
      {purged ? <div className="small">{purged}</div> : null}
    </Card>
  );
}
