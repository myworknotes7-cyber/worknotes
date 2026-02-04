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
      <div className="font-bold">Авторазбор</div>
      <div className="small mt-1.5">
        Выберите, что можно разбирать автоматически по типу контента. Ссылки на посты обычно лучше разбирать вручную.
      </div>
      {!rules ? (
        <div className="small mt-2.5">Загрузка правил…</div>
      ) : (
        <div className="mt-2.5">
          <div className="switchRow">
            <div className="switchLabel">
              <div className="switchTitle">Видео</div>
              <div className="switchHint">Авто-тег: #video</div>
            </div>
            <Toggle value={rules.auto_video} onChange={(v) => onSave({ ...rules, auto_video: v })} />
          </div>
          <div className="switchRow">
            <div className="switchLabel">
              <div className="switchTitle">Аудио / Голосовые</div>
              <div className="switchHint">Авто-тег: #audio</div>
            </div>
            <Toggle value={rules.auto_audio} onChange={(v) => onSave({ ...rules, auto_audio: v })} />
          </div>
          <div className="switchRow">
            <div className="switchLabel">
              <div className="switchTitle">Фото</div>
              <div className="switchHint">Авто-тег: #photo</div>
            </div>
            <Toggle value={rules.auto_photo} onChange={(v) => onSave({ ...rules, auto_photo: v })} />
          </div>
          <div className="switchRow">
            <div className="switchLabel">
              <div className="switchTitle">Документы</div>
              <div className="switchHint">Авто-тег: #doc</div>
            </div>
            <Toggle value={rules.auto_doc} onChange={(v) => onSave({ ...rules, auto_doc: v })} />
          </div>
          <div className="switchRow">
            <div className="switchLabel">
              <div className="switchTitle">Статьи / ссылки</div>
              <div className="switchHint">Авто-тег: #read</div>
            </div>
            <Toggle value={rules.auto_read} onChange={(v) => onSave({ ...rules, auto_read: v })} />
          </div>
          <div className="switchRow">
            <div className="switchLabel">
              <div className="switchTitle">Текст</div>
              <div className="switchHint">Авто-тег: #text</div>
            </div>
            <Toggle value={rules.auto_text} onChange={(v) => onSave({ ...rules, auto_text: v })} />
          </div>
          <div className="switchRow">
            <div className="switchLabel">
              <div className="switchTitle">Файлы/установки</div>
              <div className="switchHint">Авто-тег: #file</div>
            </div>
            <Toggle value={rules.auto_file} onChange={(v) => onSave({ ...rules, auto_file: v })} />
          </div>
          {busy ? <div className="small mt-1.5">Сохранение…</div> : null}
        </div>
      )}
      {saved ? <div className="small mt-2">{saved}</div> : null}
    </Card>
  );
}
