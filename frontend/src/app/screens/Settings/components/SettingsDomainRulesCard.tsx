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
          onChange={(e) => onNewDomainChange(e.target.value)}
          aria-label="Новый домен"
        />
        <div className="row">
          <Select
            className="flex-1"
            value={newMode}
            onChange={(e) => onNewModeChange(e.target.value as any)}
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
            onChange={(e) => onNewTagChange(e.target.value)}
            className="flex-1"
            aria-label="Новый тег"
          />
        </div>
        <div className="row">
          <Button variant="secondary" className="flex-1 text-left justify-start" onClick={onToggleSub} disabled={busy}>
            Поддомены: <b>{newSub ? "да" : "нет"}</b>
          </Button>
          <Button
            variant="secondary"
            className="flex-1 text-left justify-start"
            onClick={onTogglePinned}
            disabled={busy}
          >
            На Главной: <b>{newPinned ? "да" : "нет"}</b>
          </Button>
        </div>
        <Button variant="primary" disabled={busy} onClick={onAddRule}>
          Добавить правило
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
                Тег: <b>{r.tag_name}</b> · Поддомены: {r.include_subdomains ? "да" : "нет"} · На Главной:{" "}
                {r.is_pinned ? "да" : "нет"}
              </div>
              <div className="row mt-2.5">
                <Button
                  variant="danger"
                  className="flex-1"
                  disabled={busy}
                  onClick={() => onToggleRulePinned(r)}
                >
                  {r.is_pinned ? "Убрать с Главной" : "Показать на Главной"}
                </Button>
                <Button variant="secondary" className="flex-1" disabled={busy} onClick={() => onDeleteRule(r)}>
                  Удалить
                </Button>
              </div>
            </Card>
          ))
        ) : (
          <div className="small mt-2">Правил доменов пока нет.</div>
        )}
      </div>
    </Card>
  );
}
