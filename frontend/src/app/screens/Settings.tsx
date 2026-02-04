import AppShell from "../components/AppShell";
import ConfirmSheet from "../components/ConfirmSheet";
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
import { HttpError } from "../api/http";
import { devSeed } from "../api/dev";
import { useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import SettingsSubscriptionCard from "./Settings/components/SettingsSubscriptionCard";
import SettingsAutoProcessCard from "./Settings/components/SettingsAutoProcessCard";
import SettingsDomainRulesCard from "./Settings/components/SettingsDomainRulesCard";
import SettingsDataCard from "./Settings/components/SettingsDataCard";
import SettingsPrivacyCard from "./Settings/components/SettingsPrivacyCard";
import SettingsDevCard from "./Settings/components/SettingsDevCard";
import SettingsDangerZone from "./Settings/components/SettingsDangerZone";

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
        if (
          e.detail === "RULE_EXISTS" ||
          e.detail === "RULE_DUPLICATE" ||
          e.detail?.startsWith("RULE_CONFLICT")
        ) {
          setSaved("Похожее правило уже существует");
          setTimeout(() => setSaved(""), 1600);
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
  async function refreshSubscription() {
    const s = await getSubscription(props.token);
    setSub(s);
    setSubMsg("РћР±РЅРѕРІР»РµРЅРѕ");
    setTimeout(() => setSubMsg(""), 1200);
  }
  function handleOpenPro() {
    const url = links?.telegram_url || links?.web_url;
    if (!url) return;
    const tg = (window as any).Telegram?.WebApp;
    if (tg?.openTelegramLink && url.startsWith("https://t.me/")) tg.openTelegramLink(url);
    else window.open(url, "_blank");
  }
  async function toggleRulePinned(rule: DomainRule) {
    setBusy(true);
    try {
      const upd = await updateDomainRule(props.token, rule.id, { ...rule, is_pinned: !rule.is_pinned } as any);
      setDomainRules(domainRules.map((x) => (x.id === rule.id ? upd : x)));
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
  async function removeDomainRule(rule: DomainRule) {
    setBusy(true);
    try {
      await deleteDomainRule(props.token, rule.id);
      setDomainRules(domainRules.filter((x) => x.id !== rule.id));
    } finally {
      setBusy(false);
    }
  }
  async function handlePurge() {
    const res = await purgeDeleted(props.token);
    invalidateSummaryCache();
    invalidatePinnedDomainsCache();
    setPurged(`РћС‡РёС‰РµРЅРѕ: ${res.purged}`);
    setTimeout(() => setPurged(""), 1600);
  }
  async function handleDevSeed() {
    setDevBusy(true);
    setDevMsg("");
    try {
      await devSeed(props.token, true);
      setDevMsg("Р“РѕС‚РѕРІРѕ. РџРµСЂРµР·Р°РіСЂСѓР¶Р°СЋ...");
      nav("/");
      setTimeout(() => window.location.reload(), 100);
    } catch (e: any) {
      const msg = e instanceof HttpError ? e.detail || e.message : "Seed failed";
      setDevMsg(msg);
    } finally {
      setDevBusy(false);
    }
  }







  return (



    <AppShell



      title="Настройки"



      back



      backFallback="/"



    >



      <div className="col" aria-hidden={confirm}>
        <SettingsSubscriptionCard
          sub={sub}
          links={links}
          subMsg={subMsg}
          onOpenPro={handleOpenPro}
          onRefresh={refreshSubscription}
        />
        <SettingsAutoProcessCard rules={rules} busy={busy} saved={saved} onSave={save} />
        <SettingsDomainRulesCard
          domainRules={domainRules}
          newDomain={newDomain}
          newTag={newTag}
          newMode={newMode}
          newPinned={newPinned}
          newSub={newSub}
          busy={busy}
          saved={saved}
          onNewDomainChange={setNewDomain}
          onNewTagChange={setNewTag}
          onNewModeChange={setNewMode}
          onTogglePinned={() => setNewPinned(!newPinned)}
          onToggleSub={() => setNewSub(!newSub)}
          onAddRule={addDomainRule}
          onToggleRulePinned={toggleRulePinned}
          onDeleteRule={removeDomainRule}
        />
        <SettingsDataCard purged={purged} onPurge={handlePurge} />
        <SettingsPrivacyCard />
        {import.meta.env.DEV ? (
          <SettingsDevCard devBusy={devBusy} devMsg={devMsg} onSeed={handleDevSeed} />
        ) : null}
        <SettingsDangerZone confirm={confirm} onOpenConfirm={() => setConfirm(true)} />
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







