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
      <div className="font-bold">Подписка Pro</div>
      <div className="small mt-1.5">
        Pro включает: правила доменов, авторазбор (по типам/правилам), быстрые папки на Главной.
      </div>
      {!sub ? (
        <div className="small mt-2.5">Загрузка статуса…</div>
      ) : (
        <div className="mt-2.5">
          <div className="row items-center">
            <div className="font-bold">
              {sub.plan === "pro" && (sub.status === "active" || sub.status === "canceled")
                ? "Pro активен"
                : "Бесплатный"}
            </div>
            <div className="muted small ml-auto">
              {sub.current_period_end ? `до ${new Date(sub.current_period_end).toLocaleDateString()}` : ""}
            </div>
          </div>
          <div className="row mt-2.5">
            <Button
              variant="primary"
              disabled={!links?.telegram_url && !links?.web_url}
              onClick={onOpenPro}
            >
              Получить Pro
            </Button>
            <Button variant="secondary" onClick={onRefresh}>
              Обновить
            </Button>
          </div>
          {subMsg ? <div className="small mt-2">{subMsg}</div> : null}
          {!links?.telegram_url && !links?.web_url ? (
            <div className="small mt-2">
              Ссылка оплаты не настроена (нужны TRIBUTE_* переменные на backend).
            </div>
          ) : null}
        </div>
      )}
    </Card>
  );
}
