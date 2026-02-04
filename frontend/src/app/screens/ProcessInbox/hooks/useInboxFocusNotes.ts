import { useCallback, useEffect, useMemo, useState } from "react";
import type { NoteItem } from "../../../api/notes";

export default function useInboxFocusNotes(params: {
  focusIds: number[];
  inboxItems: NoteItem[];
  token: string;
  getNote: (token: string, id: number) => Promise<NoteItem>;
}) {
  const { focusIds, inboxItems, token, getNote } = params;
  const noteById = useMemo(() => {
    const map = new Map<number, NoteItem>();
    for (const item of inboxItems) {
      map.set(item.id, item);
    }
    return map;
  }, [inboxItems]);

  const [focusNotesById, setFocusNotesById] = useState<Map<number, NoteItem>>(new Map());

  const getFocusNote = useCallback(
    (id: number) => noteById.get(id) ?? focusNotesById.get(id) ?? null,
    [noteById, focusNotesById]
  );

  useEffect(() => {
    if (!focusIds.length || focusIds.length <= 1) {
      setFocusNotesById(new Map());
      return;
    }
    const missing = focusIds.filter((id) => !noteById.has(id));
    if (!missing.length) {
      setFocusNotesById(new Map());
      return;
    }
    let cancelled = false;
    void (async () => {
      const entries = await Promise.all(
        missing.map(async (id) => {
          try {
            const note = await getNote(token, id);
            return note ? ([id, note] as const) : null;
          } catch {
            return null;
          }
        })
      );
      if (cancelled) return;
      const map = new Map<number, NoteItem>();
      for (const entry of entries) {
        if (entry) map.set(entry[0], entry[1]);
      }
      setFocusNotesById(map);
    })();
    return () => {
      cancelled = true;
    };
  }, [focusIds.join(","), noteById, token, getNote]);

  return { noteById, getFocusNote };
}
