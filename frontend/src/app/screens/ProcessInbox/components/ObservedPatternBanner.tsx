import { Button, Card } from "../../../../ui/primitives";
import type { ObservedPatternSuggestion } from "../../../api/observedPatterns";

type ObservedPatternBannerProps = {
  suggestion: ObservedPatternSuggestion | null;
  busy: boolean;
  onAccept: () => void;
  onDismiss: () => void;
  onIgnore: () => void;
};

export default function ObservedPatternBanner({
  suggestion,
  busy,
  onAccept,
  onDismiss,
  onIgnore,
}: ObservedPatternBannerProps) {
  if (!suggestion) return null;
  return (
    <Card className="p-3" data-testid="observed-pattern-banner">
      <div className="font-semibold">
        Вы {suggestion.count} раз перемещали файлы {suggestion.file_kind} в "{suggestion.target.title}".
      </div>
      <div className="row gap-2.5 mt-2.5">
        <Button data-testid="observed-pattern-accept" onClick={onAccept} disabled={busy}>
          Создать правило
        </Button>
        <Button data-testid="observed-pattern-dismiss" variant="secondary" onClick={onDismiss} disabled={busy}>
          Не сейчас
        </Button>
        <Button data-testid="observed-pattern-ignore" variant="ghost" onClick={onIgnore} disabled={busy}>
          Не предлагать
        </Button>
      </div>
    </Card>
  );
}
