import { useCallback, useState } from "react";
import { acceptObservedPattern, dismissObservedPattern, ignoreObservedPattern } from "../../../api/observedPatterns";
import type { ObservedPatternSuggestion } from "../utils/inboxUtils";

export default function useInboxObservedPatterns(params: {
  token: string;
  observedSuggestion: ObservedPatternSuggestion | null;
  setObservedSuggestion: (next: ObservedPatternSuggestion | null) => void;
  loadPreview: () => Promise<void>;
}) {
  const { token, observedSuggestion, setObservedSuggestion, loadPreview } = params;
  const [observedBusy, setObservedBusy] = useState(false);

  const onAcceptObserved = useCallback(async () => {
    if (!token || !observedSuggestion || observedBusy) return;
    setObservedBusy(true);
    try {
      await acceptObservedPattern(token, observedSuggestion.id);
      setObservedSuggestion(null);
      await loadPreview();
    } finally {
      setObservedBusy(false);
    }
  }, [loadPreview, observedBusy, observedSuggestion, setObservedSuggestion, token]);

  const onDismissObserved = useCallback(async () => {
    if (!token || !observedSuggestion || observedBusy) return;
    setObservedBusy(true);
    try {
      await dismissObservedPattern(token, observedSuggestion.id);
      setObservedSuggestion(null);
    } finally {
      setObservedBusy(false);
    }
  }, [observedBusy, observedSuggestion, setObservedSuggestion, token]);

  const onIgnoreObserved = useCallback(async () => {
    if (!token || !observedSuggestion || observedBusy) return;
    setObservedBusy(true);
    try {
      await ignoreObservedPattern(token, observedSuggestion.id);
      setObservedSuggestion(null);
    } finally {
      setObservedBusy(false);
    }
  }, [observedBusy, observedSuggestion, setObservedSuggestion, token]);

  return { observedBusy, onAcceptObserved, onDismissObserved, onIgnoreObserved };
}
