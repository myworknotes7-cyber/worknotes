import AppShell from "../components/AppShell";
import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { getSubscription, getTributeLinks, Subscription, TributeLinks } from "../api/subscription";
import { Button, Card } from "../../ui/primitives";

function reasonText(reason?: string) {
  switch (reason) {
    case "PRO_REQUIRED_BULK_ACTIONS":
      return "Массовые действия доступны только в Pro: выбрать несколько заметок и разом отправить в архив или присвоить тег.";
    case "PRO_REQUIRED_DOMAIN_AUTO":
      return "Авто-режим для правил доменов доступен только в Pro (автоматически ставит тег по домену).";
    case "PRO_REQUIRED_MORE_DOMAIN_RULES":
      return "В бесплатном тарифе можно создать до 2 доменных правил. Для большего количества нужен Pro.";
    case "PRO_REQUIRED_MORE_PINNED_DOMAINS":
      return "В бесплатном тарифе можно закрепить на Главной только 1 доменную папку. Для большего количества нужен Pro.";
    default:
      return "Оформите Pro, чтобы разблокировать расширенные функции.";
  }
}

export default function ProScreen(props: { token: string }) {
  const nav = useNavigate();
  const loc = useLocation();
  const reason = useMemo(() => new URLSearchParams(loc.search).get("reason") || undefined, [loc.search]);

  const [sub, setSub] = useState<Subscription | null>(null);
  const [links, setLinks] = useState<TributeLinks | null>(null);
  const [msg, setMsg] = useState("");

  const isPro = !!sub && sub.plan === "pro" && (sub.status === "active" || sub.status === "canceled");

  useEffect(() => {
    (async () => {
      const [s, l] = await Promise.all([getSubscription(props.token), getTributeLinks(props.token)]);
      setSub(s);
      setLinks(l);
    })();
  }, [props.token]);

  const openPay = () => {
    const url = links?.telegram_url || links?.web_url;
    if (!url) return;
    const tg = (window as any).Telegram?.WebApp;
    if (tg?.openTelegramLink && url.startsWith("https://t.me/")) tg.openTelegramLink(url);
    else window.open(url, "_blank");
  };

  return (
    <AppShell
      title="WorkNotes Pro"
      back
      backFallback="/"
      right={
        <Button
          variant="ghost"
          onClick={() => nav("/")}
          aria-label="Закрыть"
          className="h-9 w-10 justify-center px-0"
          style={{ border: "none", boxShadow: "none" }}
        >
          ✕
        </Button>
      }
    >
      <div className="col">
        <Card style={{ padding: 14 }}>
          <div style={{ fontWeight: 900, fontSize: 18 }}>Pro</div>
          <div className="small" style={{ marginTop: 8 }}>
            {reasonText(reason)}
          </div>

          {sub ? (
            <div className="row" style={{ marginTop: 12, alignItems: "center" }}>
              <div style={{ fontWeight: 800 }}>{isPro ? "Pro активен" : "Бесплатный"}</div>
              <div className="muted small" style={{ marginLeft: "auto" }}>
                {sub.current_period_end ? `до ${new Date(sub.current_period_end).toLocaleDateString()}` : ""}
              </div>
            </div>
          ) : (
            <div className="small" style={{ marginTop: 12 }}>
              Загрузка статуса…
            </div>
          )}

          <div className="row" style={{ marginTop: 12 }}>
            <Button variant="primary" onClick={openPay} disabled={!links?.telegram_url && !links?.web_url}>
              Получить Pro
            </Button>
            <Button
              variant="secondary"
              onClick={async () => {
                const s = await getSubscription(props.token);
                setSub(s);
                setMsg("Статус обновлён");
                setTimeout(() => setMsg(""), 1200);
              }}
            >
              Обновить статус
            </Button>
          </div>

          {msg ? (
            <div className="small" style={{ marginTop: 8 }}>
              {msg}
            </div>
          ) : null}
          {!links?.telegram_url && !links?.web_url ? (
            <div className="small" style={{ marginTop: 8 }}>
              Ссылка оплаты не настроена (нужны TRIBUTE_* переменные на backend).
            </div>
          ) : null}
        </Card>

        <Card style={{ padding: 14 }}>
          <div style={{ fontWeight: 800 }}>Что даёт Pro</div>
          <ul className="small" style={{ marginTop: 10, paddingLeft: 18 }}>
            <li>
              <b>Массовые действия</b>: выбрать несколько заметок → тег/архив.
            </li>
            <li>
              <b>Правила доменов</b>: больше правил, больше закреплений на Главной.
            </li>
            <li>
              <b>Авто-режим домена</b>: тег ставится автоматически при сохранении ссылки.
            </li>
            <li>Дальше по плану: поиск по заметкам.</li>
          </ul>
          <Button variant="secondary" style={{ marginTop: 10 }} onClick={() => nav("/settings")}>
            Открыть настройки
          </Button>
        </Card>
      </div>
    </AppShell>
  );
}
