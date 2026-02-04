import { Button, Card, Input, Select } from "../../../../ui/primitives";
import type { DomainRule } from "../../api/domains";

type SettingsDomainRulesCardProps = {
  domainRules: DomainRule[];
  newDomain: string;
  newTag: string;
  newMode: "auto" | "suggest" | "manual";
  newPinned: boolean;
  newSub: boolean;
  busy: boolean;
  saved: string;
  onNewDomainChange: (value: string) => void;
  onNewTagChange: (value: string) => void;
  onNewModeChange: (value: "auto" | "suggest" | "manual") => void;
  onTogglePinned: () => void;
  onToggleSub: () => void;
  onAddRule: () => void;
  onToggleRulePinned: (rule: DomainRule) => void;
  onDeleteRule: (rule: DomainRule) => void;
};

export default function SettingsDomainRulesCard({
  domainRules,
  newDomain,
  newTag,
  newMode,
  newPinned,
  newSub,
  busy,
  saved,
  onNewDomainChange,
  onNewTagChange,
  onNewModeChange,
  onTogglePinned,
  onToggleSub,
  onAddRule,
  onToggleRulePinned,
  onDeleteRule,
}: SettingsDomainRulesCardProps) {
  return (
    <Card id="domains" className="p-4">
      <div className="font-bold">РџСЂР°РІРёР»Р° РґРѕРјРµРЅРѕРІ</div>
      <div className="small mt-1.5">
        Р”РѕР±Р°РІСЊС‚Рµ РґРѕРјРµРЅ (РЅР°РїСЂРёРјРµСЂ, test.ru) Рё РІС‹Р±РµСЂРёС‚Рµ СЂРµР¶РёРј: Р°РІС‚Рѕ вЂ” Р°РІС‚РѕРјР°С‚РёС‡РµСЃРєРё СЃС‚Р°РІРёС‚СЊ С‚РµРі; РїСЂРµРґР»Р°РіР°С‚СЊ вЂ” РїРѕРєР°Р·С‹РІР°С‚СЊ С‚РµРі
        РІ СЂСѓС‡РЅРѕРј СЂР°Р·Р±РѕСЂРµ; РІСЂСѓС‡РЅСѓСЋ вЂ” С‚РѕР»СЊРєРѕ РІСЂСѓС‡РЅСѓСЋ.
        <br />
        <span className="muted">
          Р›РёРјРёС‚С‹ Р±РµСЃРїР»Р°С‚РЅРѕРіРѕ С‚Р°СЂРёС„Р°: РґРѕ 2 РїСЂР°РІРёР», Р°РІС‚Рѕ Р·Р°РїСЂРµС‰С‘РЅ, РЅР° Р“Р»Р°РІРЅРѕР№ вЂ” 1 Р·Р°РєСЂРµРїР»РµРЅРёРµ. РћСЃС‚Р°Р»СЊРЅРѕРµ вЂ” Pro.
        </span>
      </div>
      <div className="col mt-2.5">
        <Input
          placeholder="domain.ru"
          value={newDomain}
          onChange={(e) => onNewDomainChange(e.target.value)}
          aria-label="РќРѕРІС‹Р№ РґРѕРјРµРЅ"
        />
        <div className="row">
          <Select
            className="flex-1"
            value={newMode}
            onChange={(e) => onNewModeChange(e.target.value as any)}
            aria-label="Р РµР¶РёРј"
            disabled={busy}
          >
            <option value="auto">Р°РІС‚Рѕ</option>
            <option value="suggest">РїСЂРµРґР»Р°РіР°С‚СЊ</option>
            <option value="manual">РІСЂСѓС‡РЅСѓСЋ</option>
          </Select>
          <Input
            placeholder="#tag"
            value={newTag}
            onChange={(e) => onNewTagChange(e.target.value)}
            className="flex-1"
            aria-label="РќРѕРІС‹Р№ С‚РµРі"
          />
        </div>
        <div className="row">
          <Button variant="secondary" className="flex-1 text-left justify-start" onClick={onToggleSub} disabled={busy}>
            РџРѕРґРґРѕРјРµРЅС‹: <b>{newSub ? "РґР°" : "РЅРµС‚"}</b>
          </Button>
          <Button
            variant="secondary"
            className="flex-1 text-left justify-start"
            onClick={onTogglePinned}
            disabled={busy}
          >
            РќР° Р“Р»Р°РІРЅРѕР№: <b>{newPinned ? "РґР°" : "РЅРµС‚"}</b>
          </Button>
        </div>
        <Button variant="primary" disabled={busy} onClick={onAddRule}>
          Р”РѕР±Р°РІРёС‚СЊ РїСЂР°РІРёР»Рѕ
        </Button>
      </div>
      {saved ? <div className="small mt-2">{saved}</div> : null}
      <div className="col mt-3">
        {domainRules.length ? (
          domainRules.map((r) => (
            <Card key={r.id} className="p-3 shadow-none">
              <div className="font-bold">
                {r.domain} <span className="muted">В· {r.mode}</span>
              </div>
              <div className="small mt-1.5">
                РўРµРі: <b>{r.tag_name}</b> В· РџРѕРґРґРѕРјРµРЅС‹: {r.include_subdomains ? "РґР°" : "РЅРµС‚"} В· РќР° Р“Р»Р°РІРЅРѕР№:{" "}
                {r.is_pinned ? "РґР°" : "РЅРµС‚"}
              </div>
              <div className="row mt-2.5">
                <Button
                  variant="danger"
                  className="flex-1"
                  disabled={busy}
                  onClick={() => onToggleRulePinned(r)}
                >
                  {r.is_pinned ? "РЈР±СЂР°С‚СЊ СЃ Р“Р»Р°РІРЅРѕР№" : "РџРѕРєР°Р·Р°С‚СЊ РЅР° Р“Р»Р°РІРЅРѕР№"}
                </Button>
                <Button variant="secondary" className="flex-1" disabled={busy} onClick={() => onDeleteRule(r)}>
                  РЈРґР°Р»РёС‚СЊ
                </Button>
              </div>
            </Card>
          ))
        ) : (
          <div className="small mt-2">РџСЂР°РІРёР» РґРѕРјРµРЅРѕРІ РїРѕРєР° РЅРµС‚.</div>
        )}
      </div>
    </Card>
  );
}
