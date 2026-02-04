import { Button, Card } from "../../../../ui/primitives";
import type { Subscription, TributeLinks } from "../../api/subscription";

type SettingsSubscriptionCardProps = {
  sub: Subscription | null;
  links: TributeLinks | null;
  subMsg: string;
  onOpenPro: () => void;
  onRefresh: () => void;
};

export default function SettingsSubscriptionCard({
  sub,
  links,
  subMsg,
  onOpenPro,
  onRefresh,
}: SettingsSubscriptionCardProps) {
  return (
    <Card className="p-4">
      <div className="font-bold">РџРѕРґРїРёСЃРєР° Pro</div>
      <div className="small mt-1.5">
        Pro РІРєР»СЋС‡Р°РµС‚: РїСЂР°РІРёР»Р° РґРѕРјРµРЅРѕРІ, Р°РІС‚РѕСЂР°Р·Р±РѕСЂ (РїРѕ С‚РёРїР°Рј/РїСЂР°РІРёР»Р°Рј), Р±С‹СЃС‚СЂС‹Рµ РїР°РїРєРё РЅР° Р“Р»Р°РІРЅРѕР№.
      </div>
      {!sub ? (
        <div className="small mt-2.5">Р—Р°РіСЂСѓР·РєР° СЃС‚Р°С‚СѓСЃР°вЂ¦</div>
      ) : (
        <div className="mt-2.5">
          <div className="row items-center">
            <div className="font-bold">
              {sub.plan === "pro" && (sub.status === "active" || sub.status === "canceled")
                ? "Pro Р°РєС‚РёРІРµРЅ"
                : "Р‘РµСЃРїР»Р°С‚РЅС‹Р№"}
            </div>
            <div className="muted small ml-auto">
              {sub.current_period_end ? `РґРѕ ${new Date(sub.current_period_end).toLocaleDateString()}` : ""}
            </div>
          </div>
          <div className="row mt-2.5">
            <Button
              variant="primary"
              disabled={!links?.telegram_url && !links?.web_url}
              onClick={onOpenPro}
            >
              РџРѕР»СѓС‡РёС‚СЊ Pro
            </Button>
            <Button variant="secondary" onClick={onRefresh}>
              РћР±РЅРѕРІРёС‚СЊ
            </Button>
          </div>
          {subMsg ? <div className="small mt-2">{subMsg}</div> : null}
          {!links?.telegram_url && !links?.web_url ? (
            <div className="small mt-2">
              РЎСЃС‹Р»РєР° РѕРїР»Р°С‚С‹ РЅРµ РЅР°СЃС‚СЂРѕРµРЅР° (РЅСѓР¶РЅС‹ TRIBUTE_* РїРµСЂРµРјРµРЅРЅС‹Рµ РЅР° backend).
            </div>
          ) : null}
        </div>
      )}
    </Card>
  );
}
