import { Button } from "../../../../ui/primitives";

type SettingsDangerZoneProps = {
  confirm: boolean;
  onOpenConfirm: () => void;
};

export default function SettingsDangerZone({ confirm, onOpenConfirm }: SettingsDangerZoneProps) {
  return (
    <>
      <Button variant="danger" onClick={onOpenConfirm} hidden={confirm}>
        РЈРґР°Р»РёС‚СЊ РІСЃРµ РґР°РЅРЅС‹Рµ
      </Button>
      <div className="small" hidden={confirm}>
        РЈРґР°Р»СЏРµС‚ РІСЃРµ Р·Р°РјРµС‚РєРё Рё С‚РµРіРё. РџСЂР°РІРёР»Р° РґРѕРјРµРЅРѕРІ, Р°РІС‚РѕСЂР°Р·Р±РѕСЂ Рё РїРѕРґРїРёСЃРєР°/Р±РёР»Р»РёРЅРі РЅРµ С‚СЂРѕРіР°СЋС‚СЃСЏ.
      </div>
    </>
  );
}
