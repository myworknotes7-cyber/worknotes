import { Card } from "../../../../ui/primitives";

export default function SettingsPrivacyCard() {
  return (
    <Card className="p-4">
      <div className="font-bold">Приватность</div>
      <div className="small mt-1.5">
        Мы не храним файлы, только указатели (file_id) и текст/подписи заметок, чтобы вы могли разбирать инбокс.
      </div>
    </Card>
  );
}
