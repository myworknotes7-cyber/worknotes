import { Card } from "../../../../ui/primitives";
import Toggle from "../../../components/Toggle";
import type { UserRules } from "../../api/rules";

type SettingsAutoProcessCardProps = {
  rules: UserRules | null;
  busy: boolean;
  saved: string;
  onSave: (next: UserRules) => void;
};

export default function SettingsAutoProcessCard({
  rules,
  busy,
  saved,
  onSave,
}: SettingsAutoProcessCardProps) {
  return (
    <Card className="p-4">
      <div className="font-bold">РђРІС‚РѕСЂР°Р·Р±РѕСЂ</div>
      <div className="small mt-1.5">
        Р’С‹Р±РµСЂРёС‚Рµ, С‡С‚Рѕ РјРѕР¶РЅРѕ СЂР°Р·Р±РёСЂР°С‚СЊ Р°РІС‚РѕРјР°С‚РёС‡РµСЃРєРё РїРѕ С‚РёРїСѓ РєРѕРЅС‚РµРЅС‚Р°. РЎСЃС‹Р»РєРё РЅР° РїРѕСЃС‚С‹ РѕР±С‹С‡РЅРѕ Р»СѓС‡С€Рµ СЂР°Р·Р±РёСЂР°С‚СЊ РІСЂСѓС‡РЅСѓСЋ.
      </div>
      {!rules ? (
        <div className="small mt-2.5">Р—Р°РіСЂСѓР·РєР° РїСЂР°РІРёР»вЂ¦</div>
      ) : (
        <div className="mt-2.5">
          <div className="switchRow">
            <div className="switchLabel">
              <div className="switchTitle">Р’РёРґРµРѕ</div>
              <div className="switchHint">РђРІС‚Рѕ-С‚РµРі: #video</div>
            </div>
            <Toggle value={rules.auto_video} onChange={(v) => onSave({ ...rules, auto_video: v })} />
          </div>
          <div className="switchRow">
            <div className="switchLabel">
              <div className="switchTitle">РђСѓРґРёРѕ / Р“РѕР»РѕСЃРѕРІС‹Рµ</div>
              <div className="switchHint">РђРІС‚Рѕ-С‚РµРі: #audio</div>
            </div>
            <Toggle value={rules.auto_audio} onChange={(v) => onSave({ ...rules, auto_audio: v })} />
          </div>
          <div className="switchRow">
            <div className="switchLabel">
              <div className="switchTitle">Р¤РѕС‚Рѕ</div>
              <div className="switchHint">РђРІС‚Рѕ-С‚РµРі: #photo</div>
            </div>
            <Toggle value={rules.auto_photo} onChange={(v) => onSave({ ...rules, auto_photo: v })} />
          </div>
          <div className="switchRow">
            <div className="switchLabel">
              <div className="switchTitle">Р”РѕРєСѓРјРµРЅС‚С‹</div>
              <div className="switchHint">РђРІС‚Рѕ-С‚РµРі: #doc</div>
            </div>
            <Toggle value={rules.auto_doc} onChange={(v) => onSave({ ...rules, auto_doc: v })} />
          </div>
          <div className="switchRow">
            <div className="switchLabel">
              <div className="switchTitle">РЎС‚Р°С‚СЊРё / СЃСЃС‹Р»РєРё</div>
              <div className="switchHint">РђРІС‚Рѕ-С‚РµРі: #read</div>
            </div>
            <Toggle value={rules.auto_read} onChange={(v) => onSave({ ...rules, auto_read: v })} />
          </div>
          <div className="switchRow">
            <div className="switchLabel">
              <div className="switchTitle">РўРµРєСЃС‚</div>
              <div className="switchHint">РђРІС‚Рѕ-С‚РµРі: #text</div>
            </div>
            <Toggle value={rules.auto_text} onChange={(v) => onSave({ ...rules, auto_text: v })} />
          </div>
          <div className="switchRow">
            <div className="switchLabel">
              <div className="switchTitle">Р¤Р°Р№Р»С‹/СѓСЃС‚Р°РЅРѕРІРєРё</div>
              <div className="switchHint">РђРІС‚Рѕ-С‚РµРі: #file</div>
            </div>
            <Toggle value={rules.auto_file} onChange={(v) => onSave({ ...rules, auto_file: v })} />
          </div>
          {busy ? <div className="small mt-1.5">РЎРѕС…СЂР°РЅРµРЅРёРµвЂ¦</div> : null}
        </div>
      )}
      {saved ? <div className="small mt-2">{saved}</div> : null}
    </Card>
  );
}
