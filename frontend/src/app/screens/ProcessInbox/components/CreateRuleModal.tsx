import { Button, Input, Radio, Select } from "../../../../ui/primitives";
import Modal from "../../../components/Modal";

type CreateRuleModalProps = {
  open: boolean;
  mode: "domain" | "type" | "extension";
  domain: string;
  target: string;
  tag: string;
  fileKind: string;
  domains: string[];
  busy: boolean;
  onClose: () => void;
  onModeChange: (mode: "domain" | "type" | "extension") => void;
  onDomainChange: (value: string) => void;
  onTargetChange: (value: string) => void;
  onTagChange: (value: string) => void;
  onFileKindChange: (value: string) => void;
  onSubmit: () => void;
};

export default function CreateRuleModal({
  open,
  mode,
  domain,
  target,
  tag,
  fileKind,
  domains,
  busy,
  onClose,
  onModeChange,
  onDomainChange,
  onTargetChange,
  onTagChange,
  onFileKindChange,
  onSubmit,
}: CreateRuleModalProps) {
  if (!open) return null;
  return (
    <Modal open={open} onClose={onClose} align="top" testId="manual-create-rule">
      <div className="font-bold mb-2">Создать правило</div>
      <div className="col gap-2">
        <label className="row gap-2">
          <Radio name="create-rule-mode" checked={mode === "domain"} onChange={() => onModeChange("domain")} />
          По домену
        </label>
        <label className="row gap-2">
          <Radio name="create-rule-mode" checked={mode === "type"} onChange={() => onModeChange("type")} />
          По типу файла
        </label>
        <label className="row gap-2">
          <Radio name="create-rule-mode" checked={mode === "extension"} onChange={() => onModeChange("extension")} />
          По расширению
        </label>
      </div>
      {mode === "domain" ? (
        <div className="col gap-2.5 mt-3">
          <div className="small">Домен</div>
          <Input placeholder="example.com" value={domain} onChange={(e) => onDomainChange(e.target.value)} />
          <div className="small">Тег</div>
          <Input placeholder="#tag" value={tag} onChange={(e) => onTagChange(e.target.value)} />
        </div>
      ) : (
        <div className="col gap-2.5 mt-3">
          <div className="small">{mode === "type" ? "Тип файла" : "Расширение файла"}</div>
          <Input
            placeholder={mode === "type" ? "image/*, audio/*" : ".pdf"}
            value={fileKind}
            onChange={(e) => onFileKindChange(e.target.value)}
          />
          <div className="small">Домен</div>
          {domains.length ? (
            <Select value={target} onChange={(e) => onTargetChange(e.target.value)}>
              {domains.map((opt) => (
                <option key={opt} value={opt}>
                  {opt === "unsorted" ? "Входящие" : opt}
                </option>
              ))}
            </Select>
          ) : (
            <div className="small">Нет доменов. Добавьте в настройках.</div>
          )}
          <div className="small">Тег</div>
          <Input placeholder="#tag" value={tag} onChange={(e) => onTagChange(e.target.value)} />
        </div>
      )}
      <div className="row gap-2.5 mt-3">
        <Button variant="secondary" onClick={onClose}>
          Отмена
        </Button>
        <Button onClick={onSubmit} disabled={busy}>
          {busy ? "Создаём..." : "Создать"}
        </Button>
      </div>
    </Modal>
  );
}
