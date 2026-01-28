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







import { Button, Card, Input, Select } from "../../ui/primitives";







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



      if (e instanceof HttpError && e.status === 409) {

        if (e.detail === "RULE_EXISTS" || e.detail === "RULE_DUPLICATE") {
          setSaved("????? ??????? ??? ??????????");
          setTimeout(() => setSaved(""), 1600);
          return;
        }
        if (e.detail?.startsWith("RULE_CONFLICT")) {
          const conflictDomain = e.detail.split(":", 2)[1] || "";
          setSaved(
            conflictDomain
              ? `??????? ??????????? ? ??????? ${conflictDomain}`
              : "??????? ??????????? ? ????????????",
          );
          setTimeout(() => setSaved(""), 1800);
          return;
        }
        setTimeout(() => setSaved(""), 1600);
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



    >



      <div className="col" aria-hidden={confirm}>



        <Card className="p-4">



          <div className="font-bold">Подписка Pro</div>



          <div className="small mt-1.5">



            Pro включает: правила доменов, авторазбор (по типам/правилам), быстрые папки на Главной.



          </div>







          {!sub ? (



            <div className="small mt-2.5">



              Загрузка статуса…



            </div>



          ) : (



            <div className="mt-2.5">



              <div className="row items-center">



                <div className="font-bold">



                  {sub.plan === "pro" && (sub.status === "active" || sub.status === "canceled") ? "Pro активен" : "Бесплатный"}



                </div>



                <div className="muted small ml-auto">



                  {sub.current_period_end ? `до ${new Date(sub.current_period_end).toLocaleDateString()}` : ""}



                </div>



              </div>







              <div className="row mt-2.5">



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



                <div className="small mt-2">



                  {subMsg}



                </div>



              ) : null}







              {!links?.telegram_url && !links?.web_url ? (



                <div className="small mt-2">



                  Ссылка оплаты не настроена (нужны TRIBUTE_* переменные на backend).



                </div>



              ) : null}



            </div>



          )}



        </Card>







        <Card className="p-4">



          <div className="font-bold">Авторазбор</div>



          <div className="small mt-1.5">



            Выберите, что можно разбирать автоматически по типу контента. Ссылки на посты обычно лучше разбирать вручную.



          </div>







          {!rules ? (



            <div className="small mt-2.5">



              Загрузка правил…



            </div>



          ) : (



            <div className="mt-2.5">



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



                  <div className="switchHint">pdf/zip/mp3/mp4 &gt; #linkfile</div>



                </div>



                <Toggle value={rules.auto_link_files} onChange={(v) => save({ ...rules, auto_link_files: v })} />



              </div>







              {saved ? (



                <div className="small mt-2">



                  {saved}



                </div>



              ) : null}



              {busy ? (



                <div className="small mt-1.5">



                  Сохранение…



                </div>



              ) : null}



            </div>



          )}



        </Card>







        <Card id="domains" className="p-4">



          <div className="font-bold">Правила доменов</div>



          <div className="small mt-1.5">



            Добавьте домен (например, test.ru) и выберите режим: авто — автоматически ставить тег; предлагать — показывать тег



            в ручном разборе; вручную — только вручную.



            <br />



            <span className="muted">



              Лимиты бесплатного тарифа: до 2 правил, авто запрещён, на Главной — 1 закрепление. Остальное — Pro.



            </span>



          </div>







          <div className="col mt-2.5">



            <Input



              placeholder="domain.ru"



              value={newDomain}



              onChange={(e) => setNewDomain(e.target.value)}



              aria-label="Новый домен"



            />







            <div className="row">



              <Select
                className="flex-1"
                value={newMode}
                onChange={(e) => setNewMode(e.target.value as any)}
                aria-label="?????"
                disabled={busy}
              > setNewMode(e.target.value as any)}

                aria-label="Режим"

                disabled={busy}

              >

                <option value="auto">авто</option>



                <option value="suggest">предлагать</option>



                <option value="manual">вручную</option>



              </Select>







              <Input



                placeholder="#tag"



                value={newTag}



                onChange={(e) => setNewTag(e.target.value)}



                className="flex-1"



                aria-label="Новый тег"



              />



            </div>







            <div className="row">



              <Button



                variant="secondary"



                className="flex-1 text-left justify-start"



                onClick={() => setNewSub(!newSub)}



                disabled={busy}



              >



                Поддомены: <b>{newSub ? "да" : "нет"}</b>



              </Button>







              <Button



                variant="secondary"



                className="flex-1 text-left justify-start"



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



            <div className="small mt-2">



              {saved}



            </div>



          ) : null}







          <div className="col mt-3">



            {domainRules.length ? (



              domainRules.map((r) => (



                <Card key={r.id} className="p-3 shadow-none">



                  <div className="font-bold">



                    {r.domain} <span className="muted">· {r.mode}</span>



                  </div>







                  <div className="small mt-1.5">



                    Тег: <b>{r.tag_name}</b> · Поддомены: {r.include_subdomains ? "да" : "нет"} · На Главной:{" "}



                    {r.is_pinned ? "да" : "нет"}



                  </div>







                  <div className="row mt-2.5">



                    <Button



                      variant="danger"



                      className="flex-1"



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



                      className="flex-1"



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



              <div className="small mt-2">



                Правил доменов пока нет.



              </div>



            )}



          </div>



        </Card>







        <Card className="p-4">



          <div className="font-bold">Данные</div>



          <div className="small mt-1.5">



            В MVP “Удалить” отправляет в корзину (чтобы можно было отменить). Здесь можно очистить корзину полностью.



          </div>







          <Button



            variant="danger"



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



          <div className="font-bold">Приватность</div>



          <div className="small mt-1.5">



            Мы не храним файлы, только указатели (file_id) и текст/подписи заметок, чтобы вы могли разбирать инбокс.



          </div>



        </Card>







        {import.meta.env.DEV ? (



          <Card className="p-4">



            <div className="font-bold">DEV</div>



            <div className="small mt-1.5">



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



              <div className="small mt-2">



                {devMsg}



              </div>



            ) : null}



          </Card>



        ) : null}







        <Button variant="danger" onClick={() => setConfirm(true)} hidden={confirm}>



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



        confirmVariant="danger"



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







