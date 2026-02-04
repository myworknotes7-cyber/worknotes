import { useCallback, useState } from "react";
import { ignoreAutoSort } from "../../../api/inbox";
import type { PreviewItem } from "../utils/inboxUtils";

export default function useInboxIgnoreAction(params: {
  token: string;
  showIgnored: boolean;
  setPreviewItems: React.Dispatch<React.SetStateAction<PreviewItem[]>>;
  loadPreview: () => Promise<void>;
  showToast: (message: string, undo?: (() => Promise<void>) | null) => void;
  formatErrorMessage: (err: any, fallback: string) => string;
}) {
  const { token, showIgnored, setPreviewItems, loadPreview, showToast, formatErrorMessage } = params;
  const [ignoreBusyId, setIgnoreBusyId] = useState<number | null>(null);

  const onIgnore = useCallback(
    async (item: PreviewItem, ignored: boolean): Promise<boolean> => {
      if (!token || ignoreBusyId) return false;
      const noteId = item.note_id ?? 0;
      if (!noteId) return false;
      setIgnoreBusyId(noteId);
      try {
        await ignoreAutoSort(token, { note_id: noteId, ignored });
        setPreviewItems((prev) => {
          if (!showIgnored && ignored) {
            return prev.filter((entry) => entry.note_id !== noteId);
          }
          return prev.map((entry) => (entry.note_id === noteId ? { ...entry, ignored } : entry));
        });
        await loadPreview();
        const message = ignored ? "РРіРЅРѕСЂ РІРєР»СЋС‡РµРЅ" : "РРіРЅРѕСЂ СЃРЅСЏС‚";
        showToast(message, async () => {
          await ignoreAutoSort(token, { note_id: noteId, ignored: !ignored });
          await loadPreview();
          showToast("РРіРЅРѕСЂ РѕС‚РјРµРЅРµРЅ.");
        });
        return true;
      } catch (e: any) {
        showToast(formatErrorMessage(e, "РќРµ СѓРґР°Р»РѕСЃСЊ РїСЂРёРјРµРЅРёС‚СЊ РёРіРЅРѕСЂ"));
        return false;
      } finally {
        setIgnoreBusyId(null);
      }
    },
    [formatErrorMessage, ignoreBusyId, loadPreview, setPreviewItems, showIgnored, showToast, token]
  );

  return { onIgnore, ignoreBusyId };
}
