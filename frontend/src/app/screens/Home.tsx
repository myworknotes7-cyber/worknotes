import { useEffect, useState } from "react";
import AppShell from "../components/AppShell";
import PrimaryButton from "../components/PrimaryButton";
import { inboxAutoSort } from "../api/inbox";
import { getSummary, BoxesSummary } from "../api/boxes";
import { pinnedDomains, PinnedDomainFolder } from "../api/domains";
import { useNavigate } from "react-router-dom";

function Tile(props: { title: string; count: number; hint: string; onClick: () => void; testId?: string }) {
  return (
    <button className="tile" data-testid={props.testId} onClick={props.onClick} style={{ textAlign: "left" }}>
      <div className="tileTitle">{props.title}</div>
      <div className="tileCount">{props.count}</div>
      <div className="tileHint">{props.hint}</div>
    </button>
  );
}

export default function Home(props: { token: string }) {
  const nav = useNavigate();
  const [sum, setSum] = useState<BoxesSummary | null>(null);
  const [domains, setDomains] = useState<PinnedDomainFolder[]>([]);
  const [busy, setBusy] = useState(false);
  const [lastAutoMsg, setLastAutoMsg] = useState<string>("");

  
  const [globalQ, setGlobalQ] = useState<string>("");
async function refresh() {
    const [s, d] = await Promise.all([getSummary(props.token), pinnedDomains(props.token)]);
    setSum(s);
    setDomains(d);
  }

  useEffect(() => { refresh(); }, [props.token]);

  async function runAuto() {
    setBusy(true);
    try {
      const stats = await inboxAutoSort(props.token);
      setLastAutoMsg(`РђРІС‚РѕСЂР°Р·Р±РѕСЂ: РІРёРґРµРѕ ${stats.video}, Р°СѓРґРёРѕ ${stats.audio}, С„РѕС‚Рѕ ${stats.photo}, РґРѕРє ${stats.document}, linkfile ${stats.linkfile}. Р‘С‹Р»Рѕ РІ РёРЅР±РѕРєСЃРµ: ${stats.total}.`);
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  function goSearch() {
    const q = globalQ.trim();
    const qs = new URLSearchParams();
    if (q) qs.set("q", q);
    qs.set("status", "all");
    nav(`/box/all?${qs.toString()}`);
  }

  return (
    <AppShell title="WorkNotes" right={<button className="btn" onClick={() => nav("/settings")}>вљ™</button>}>
      <div className="col">
        <div className="row" style={{ gap: 10 }}>
          <input
            className="input"
            id="global-search-input"
            name="global-search"
            placeholder="РџРѕРёСЃРє РїРѕ РІСЃРµРј Р·Р°РјРµС‚РєР°РјвЂ¦"
            value={globalQ}
            onChange={(e) => setGlobalQ(e.target.value)}
            aria-label="Global search"
            onKeyDown={(e) => {
              if (e.key === "Enter") goSearch();
            }}
          />
          <button className="btn" onClick={goSearch} disabled={!globalQ.trim()}>
            РќР°Р№С‚Рё
          </button>
        </div>

        <div className="grid">
          <Tile title="РРЅР±РѕРєСЃ" count={sum?.inbox ?? 0} hint="Р‘РµР· С‚РµРіРѕРІ" onClick={() => nav("/box/inbox")} testId="tile-inbox" />
          <Tile title="Р’РёРґРµРѕ" count={sum?.video ?? 0} hint="#video" onClick={() => nav("/box/video")} testId="tile-video" />
          <Tile title="РђСѓРґРёРѕ" count={sum?.audio ?? 0} hint="#audio" onClick={() => nav("/box/audio")} testId="tile-audio" />
          <Tile title="Р¤РѕС‚Рѕ" count={sum?.photo ?? 0} hint="#photo" onClick={() => nav("/box/photo")} testId="tile-photo" />
          <Tile title="Р”РѕРєСѓРјРµРЅС‚С‹" count={sum?.doc ?? 0} hint="#doc" onClick={() => nav("/box/doc")} testId="tile-doc" />
          <Tile title="LinkFiles" count={sum?.linkfile ?? 0} hint="#linkfile" onClick={() => nav("/box/linkfile")} testId="tile-linkfile" />
        </div>

        <button className="btn" data-testid="autosort-run" onClick={runAuto} disabled={busy}>
          РђРІС‚РѕСЂР°Р·РѕР±СЂР°С‚СЊ СЃРµР№С‡Р°СЃ
        </button>
        {lastAutoMsg ? <div className="small">{lastAutoMsg}</div> : null}

{domains.length ? (
  <div className="card" style={{ padding: 14 }}>
    <div style={{ fontWeight: 800 }}>Р”РѕРјРµРЅРЅС‹Рµ РїР°РїРєРё</div>
    <div className="small" style={{ marginTop: 6 }}>Р—Р°РєСЂРµРїР»С‘РЅРЅС‹Рµ РїСЂР°РІРёР»Р° РґРѕРјРµРЅРѕРІ. РћС‚РєСЂС‹С‚РёРµ вЂ” СЌС‚Рѕ С„РёР»СЊС‚СЂ РїРѕ С‚РµРіСѓ.</div>
    <div className="col" style={{ marginTop: 10 }}>
      {domains.slice(0, 8).map(d => (
        <button key={d.id} className="btn" onClick={() => nav(`/box/tag/${encodeURIComponent(d.tag_name)}`)} style={{ textAlign: "left" }}>
          <b>{d.domain}</b> В· {d.tag_name} <span className="muted">({d.count})</span>
        </button>
      ))}
      <button className="btn" onClick={() => nav("/settings#domains")}>РЈРїСЂР°РІР»СЏС‚СЊ РїСЂР°РІРёР»Р°РјРё РґРѕРјРµРЅРѕРІ</button>
    </div>
  </div>
) : null}
        <PrimaryButton onClick={() => nav("/process")} disabled={(sum?.inbox ?? 0) === 0 || busy}>
          Р Р°Р·РѕР±СЂР°С‚СЊ РІСЂСѓС‡РЅСѓСЋ
        </PrimaryButton>

        <div className="row">
          <button className="btn" data-testid="tile-archived" style={{ flex: 1 }} onClick={() => nav("/box/archived")}>РђСЂС…РёРІ ({sum?.archived ?? 0})</button>
          <button className="btn" data-testid="tile-deleted" style={{ flex: 1 }} onClick={() => nav("/box/deleted")}>РљРѕСЂР·РёРЅР° ({sum?.deleted ?? 0})</button>
        </div>

        <div className="small">
          РРЅР±РѕРєСЃ = Р·Р°РјРµС‚РєРё Р±РµР· С‚РµРіРѕРІ. РђРІС‚РѕСЂР°Р·Р±РѕСЂ СЃС‚Р°РІРёС‚ СЃРёСЃС‚РµРјРЅС‹Рµ С‚РµРіРё Рё СѓР±РёСЂР°РµС‚ Р·Р°РјРµС‚РєРё РёР· РёРЅР±РѕРєСЃР°.
        </div>
      </div>
    </AppShell>
  );
}

