import AppShell from "../components/AppShell";
import { deleteAll, purgeDeleted } from "../api/notes";
import { invalidateSummaryCache } from "../api/boxes";
import { getRules, setRules, UserRules } from "../api/rules";
import {
  listDomainRules,
  createDomainRule,
  deleteDomainRule,
  updateDomainRule,
  DomainRule,
  invalidatePinnedDomainsCache,
} from "../api/domains";
import { getSubscription, getTributeLinks, Subscription, TributeLinks } from "../api/subscription";
import { useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import ConfirmSheet from "../components/ConfirmSheet";
import Toggle from "../components/Toggle";
import { HttpError } from "../api/http";
import { devSeed } from "../api/dev";

import { Button, Card, Input } from "../../ui/primitives";

export default function Settings(props: { token: string }) {
  const nav = useNavigate();

  const [confirm, setConfirm] = useState(false);

  const [rules, setRulesState] = useState<UserRules | null>(null);
  const [domainRules, setDomainRules] = useState<DomainRule[]>([]);

  const [newDomain, setNewDomain] = useState("");
  const [newTag, setNewTag] = useState("#");
  const [newMode, setNewMode] = useState<"auto" | "suggest" | "manual">("suggest");
  const [newPinned, setNewPinned] = useState(true);
  const [newSub, setNewSub] = useState(true);

  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState("");
  const [purged, setPurged] = useState("");

  const [sub, setSub] = useState<Subscription | null>(null);
  const [links, setLinks] = useState<TributeLinks | null>(null);
  const [subMsg, setSubMsg] = useState("");
  const [devMsg, setDevMsg] = useState("");
  const [devBusy, setDevBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const [r, dr, s, l] = await Promise.all([
        getRules(props.token),
        listDomainRules(props.token),
        getSubscription(props.token),
        getTributeLinks(props.token),
      ]);
      setSub(s);
      setLinks(l);
      setRulesState(r);
      setDomainRules(dr);
    })();
  }, [props.token]);

  async function save(next: UserRules) {
    setBusy(true);
    try {
      const r = await setRules(props.token, next);
      setRulesState(r);
      setSaved("Сохранено");
      setTimeout(() => setSaved(""), 1200);
    } finally {
      setBusy(false);
    }
  }

  async function addDomainRule() {
    if (!newDomain.trim()) return;

    setBusy(true);
    try {
      const created = await createDomainRule(props.token, {
        domain: newDomain.trim(),
        mode: newMode,
        tag_name: newTag,
        include_subdomains: newSub,
        is_pinned: newPinned,
      } as any);

      setDomainRules([created, ...domainRules]);
      setNewDomain("");
      setNewTag("#");

      setSaved("Правило добавлено");
      setTimeout(() => setSaved(""), 1200);
    } catch (e: any) {
      if (e instanceof HttpError && e.status === 402) {
        nav(`/pro?reason=${encodeURIComponent(e.detail || e.message)}`);
        return;
      }
      throw e;
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell
      title="Настройки"
      back
      backFallback="/"
      right={
        <Button
          variant="ghost"
          onClick={() => nav("/")}
          aria-label="Закрыть настройки"
          className="h-9 w-10 justify-center px-0"
          style={{ border: "none", boxShadow: "none" }}
        >
          ✕
        </Button>
      }
    >
      <div className="col" aria-hidden={confirm}>
        <Card className="p-4">
          <div style={{ fontWeight: 800 }}>Подписка Pro</div>
          <div className="small" style={{ marginTop: 6 }}>
            Pro включает: правила доменов, авторазбор (по типам/правилам), быстрые папки на Главной.
          </div>

          {!sub ? (
            <div className="small" style={{ marginTop: 10 }}>
              Загрузка статуса…
            </div>
          ) : (
            <div style={{ marginTop: 10 }}>
              <div className="row" style={{ alignItems: "center" }}>
                <div style={{ fontWeight: 800 }}>
                  {sub.plan === "pro" && (sub.status === "active" || sub.status === "canceled") ? "Pro активен" : "Бесплатный"}
                </div>
                <div className="muted small" style={{ marginLeft: "auto" }}>
                  {sub.current_period_end ? `до ${new Date(sub.current_period_end).toLocaleDateString()}` : ""}
                </div>
              </div>

              <div className="row" style={{ marginTop: 10 }}>
                <Button
                  variant="primary"
                  disabled={!links?.telegram_url && !links?.web_url}
                  onClick={() => {
                    const url = links?.telegram_url || links?.web_url;
                    if (!url) return;
                    const tg = (window as any).Telegram?.WebApp;
                    if (tg?.openTelegramLink && url.startsWith("https://t.me/")) tg.openTelegramLink(url);
                    else window.open(url, "_blank");
                  }}
                >
                  Получить Pro
                </Button>

                <Button
                  variant="secondary"
                  onClick={async () => {
                    const s = await getSubscription(props.token);
                    setSub(s);
                    setSubMsg("Обновлено");
                    setTimeout(() => setSubMsg(""), 1200);
                  }}
                >
                  Обновить
                </Button>
              </div>

              {subMsg ? (
                <div className="small" style={{ marginTop: 8 }}>
                  {subMsg}
                </div>
              ) : null}

              {!links?.telegram_url && !links?.web_url ? (
                <div className="small" style={{ marginTop: 8 }}>
                  Ссылка оплаты не настроена (нужны TRIBUTE_* переменные на backend).
                </div>
              ) : null}
            </div>
          )}
        </Card>

        <Card className="p-4">
          <div style={{ fontWeight: 800 }}>Авторазбор</div>
          <div className="small" style={{ marginTop: 6 }}>
            Выберите, что можно разбирать автоматически по типу контента. Ссылки на посты обычно лучше разбирать вручную.
          </div>

          {!rules ? (
            <div className="small" style={{ marginTop: 10 }}>
              Загрузка правил…
            </div>
          ) : (
            <div style={{ marginTop: 10 }}>
              <div className="switchRow">
                <div className="switchLabel">
                  <div className="switchTitle">Видео</div>
                  <div className="switchHint">Авто-тег: #video</div>
                </div>
                <Toggle value={rules.auto_video} onChange={(v) => save({ ...rules, auto_video: v })} />
              </div>

              <div className="switchRow">
                <div className="switchLabel">
                  <div className="switchTitle">Аудио / Голосовые</div>
                  <div className="switchHint">Авто-тег: #audio</div>
                </div>
                <Toggle value={rules.auto_audio} onChange={(v) => save({ ...rules, auto_audio: v })} />
              </div>

              <div className="switchRow">
                <div className="switchLabel">
                  <div className="switchTitle">Фото</div>
                  <div className="switchHint">Авто-тег: #photo</div>
                </div>
                <Toggle value={rules.auto_photo} onChange={(v) => save({ ...rules, auto_photo: v })} />
              </div>

              <div className="switchRow">
                <div className="switchLabel">
                  <div className="switchTitle">Документы</div>
                  <div className="switchHint">Авто-тег: #doc</div>
                </div>
                <Toggle value={rules.auto_document} onChange={(v) => save({ ...rules, auto_document: v })} />
              </div>

              <div className="switchRow">
                <div className="switchLabel">
                  <div className="switchTitle">Ссылки на файлы</div>
                  <div className="switchHint">pdf/zip/mp3/mp4 → #linkfile</div>
                </div>
                <Toggle value={rules.auto_link_files} onChange={(v) => save({ ...rules, auto_link_files: v })} />
              </div>

              {saved ? (
                <div className="small" style={{ marginTop: 8 }}>
                  {saved}
                </div>
              ) : null}
              {busy ? (
                <div className="small" style={{ marginTop: 6 }}>
                  Сохранение…
                </div>
              ) : null}
            </div>
          )}
        </Card>

        <Card id="domains" className="p-4">
          <div style={{ fontWeight: 800 }}>Правила доменов</div>
          <div className="small" style={{ marginTop: 6 }}>
            Добавьте домен (например, test.ru) и выберите режим: авто — автоматически ставить тег; предлагать — показывать тег
            в ручном разборе; вручную — только вручную.
            <br />
            <span className="muted">
              Лимиты бесплатного тарифа: до 2 правил, авто запрещён, на Главной — 1 закрепление. Остальное — Pro.
            </span>
          </div>

          <div className="col" style={{ marginTop: 10 }}>
            <Input
              placeholder="domain.ru"
              value={newDomain}
              onChange={(e) => setNewDomain(e.target.value)}
              aria-label="Новый домен"
            />

            <div className="row">
              <select
                className="input"
                value={newMode}
                onChange={(e) => setNewMode(e.target.value as any)}
                style={{ flex: 1 }}
                aria-label="Режим"
                disabled={busy}
              >
                <option value="auto">авто</option>
                <option value="suggest">предлагать</option>
                <option value="manual">вручную</option>
              </select>

              <Input
                placeholder="#tag"
                value={newTag}
                onChange={(e) => setNewTag(e.target.value)}
                style={{ flex: 1 } as any}
                aria-label="Новый тег"
              />
            </div>

            <div className="row">
              <Button
                variant="secondary"
                style={{ flex: 1, textAlign: "left", justifyContent: "flex-start" }}
                onClick={() => setNewSub(!newSub)}
                disabled={busy}
              >
                Поддомены: <b>{newSub ? "да" : "нет"}</b>
              </Button>

              <Button
                variant="secondary"
                style={{ flex: 1, textAlign: "left", justifyContent: "flex-start" }}
                onClick={() => setNewPinned(!newPinned)}
                disabled={busy}
              >
                На Главной: <b>{newPinned ? "да" : "нет"}</b>
              </Button>
            </div>

            <Button variant="primary" disabled={busy} onClick={addDomainRule}>
              Добавить правило
            </Button>
          </div>

          {saved ? (
            <div className="small" style={{ marginTop: 8 }}>
              {saved}
            </div>
          ) : null}

          <div className="col" style={{ marginTop: 12 }}>
            {domainRules.length ? (
              domainRules.map((r) => (
                <Card key={r.id} style={{ padding: 12, boxShadow: "none" }}>
                  <div style={{ fontWeight: 800 }}>
                    {r.domain} <span className="muted">· {r.mode}</span>
                  </div>

                  <div className="small" style={{ marginTop: 6 }}>
                    Тег: <b>{r.tag_name}</b> · Поддомены: {r.include_subdomains ? "да" : "нет"} · На Главной:{" "}
                    {r.is_pinned ? "да" : "нет"}
                  </div>

                  <div className="row" style={{ marginTop: 10 }}>
                    <Button
                      variant="secondary"
                      style={{ flex: 1 }}
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          const upd = await updateDomainRule(props.token, r.id, { ...r, is_pinned: !r.is_pinned } as any);
                          setDomainRules(domainRules.map((x) => (x.id === r.id ? upd : x)));
                        } catch (e: any) {
                          if (e instanceof HttpError && e.status === 402) {
                            nav(`/pro?reason=${encodeURIComponent(e.detail || e.message)}`);
                            return;
                          }
                          throw e;
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      {r.is_pinned ? "Убрать с Главной" : "Показать на Главной"}
                    </Button>

                    <Button
                      variant="secondary"
                      style={{ flex: 1 }}
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          await deleteDomainRule(props.token, r.id);
                          setDomainRules(domainRules.filter((x) => x.id !== r.id));
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      Удалить
                    </Button>
                  </div>
                </Card>
              ))
            ) : (
              <div className="small" style={{ marginTop: 8 }}>
                Правил доменов пока нет.
              </div>
            )}
          </div>
        </Card>

        <Card className="p-4">
          <div style={{ fontWeight: 800 }}>Данные</div>
          <div className="small" style={{ marginTop: 6 }}>
            В MVP “Удалить” отправляет в корзину (чтобы можно было отменить). Здесь можно очистить корзину полностью.
          </div>

          <Button
            variant="secondary"
            onClick={async () => {
              const res = await purgeDeleted(props.token);
              invalidateSummaryCache();
              invalidatePinnedDomainsCache();
              setPurged(`Очищено: ${res.purged}`);
              setTimeout(() => setPurged(""), 1600);
            }}
          >
            Очистить корзину
          </Button>

          {purged ? <div className="small">{purged}</div> : null}
        </Card>

        <Card className="p-4">
          <div style={{ fontWeight: 800 }}>Приватность</div>
          <div className="small" style={{ marginTop: 6 }}>
            Мы не храним файлы, только указатели (file_id) и текст/подписи заметок, чтобы вы могли разбирать инбокс.
          </div>
        </Card>

        {import.meta.env.DEV ? (
          <Card className="p-4">
            <div style={{ fontWeight: 800 }}>DEV</div>
            <div className="small" style={{ marginTop: 6 }}>
              Заполнение тестовыми данными для разработки.
            </div>
            <Button
              variant="primary"
              disabled={devBusy}
              onClick={async () => {
                setDevBusy(true);
                setDevMsg("");
                try {
                  await devSeed(props.token, true);
                  setDevMsg("Готово. Перезагружаю...");
                  nav("/");
                  setTimeout(() => window.location.reload(), 100);
                } catch (e: any) {
                  const msg = e instanceof HttpError ? e.detail || e.message : "Seed failed";
                  setDevMsg(msg);
                } finally {
                  setDevBusy(false);
                }
              }}
            >
              DEV: заполнить тестовыми данными (reset)
            </Button>
            {devMsg ? (
              <div className="small" style={{ marginTop: 8 }}>
                {devMsg}
              </div>
            ) : null}
          </Card>
        ) : null}

        <Button variant="secondary" onClick={() => setConfirm(true)} hidden={confirm}>
          Удалить все данные
        </Button>

        <div className="small" hidden={confirm}>
          Удаляет все заметки и теги. Правила доменов, авторазбор и подписка/биллинг не трогаются.
        </div>
      </div>

      <ConfirmSheet
        open={confirm}
        title="Удалить все данные?"
        confirmText="Удалить"
        onCancel={() => setConfirm(false)}
        onConfirm={async () => {
          await deleteAll(props.token);
          invalidateSummaryCache();
          invalidatePinnedDomainsCache();
          setConfirm(false);
          nav("/");
        }}
      />
    </AppShell>
  );
}
