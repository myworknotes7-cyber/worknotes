import { useMemo } from "react";
import { getDisplayTitle } from "../../../../shared/lib/noteDisplay";
import {
  formatFocusItemTitle,
  formatShortDate,
  getFocusTypeLabel,
  getImageSrc,
  getNoteLabel,
  getNoteVisual,
  getSourceLabel,
  stripSeedPrefix,
  type PreviewItem,
} from "../utils/inboxUtils";
import type { NoteItem } from "../../../../api/notes";

export function useInboxFocusDerived(params: {
  focusIds: number[];
  focusIndex: number;
  focusNote: NoteItem | null;
  previewItems: PreviewItem[];
  noteById: Map<number, NoteItem>;
  getFocusNote: (id: number) => NoteItem | null;
}) {
  const { focusIds, focusIndex, focusNote, previewItems, noteById, getFocusNote } = params;
  const focusId = focusIds[focusIndex] ?? 0;
  const focusItem = useMemo(() => {
    if (!focusId) return null;
    return previewItems.find((item) => item.note_id === focusId) ?? null;
  }, [previewItems, focusId]);
  const focusCount = focusIds.length;
  const focusSingle = focusCount === 1;
  const focusMulti = focusCount > 1;

  const focusVisual = useMemo(() => {
    if (!focusId) return null;
    const note = focusNote || noteById.get(focusId) || null;
    return focusItem ? getNoteVisual(focusItem, note) : { kind: "text", icon: null };
  }, [focusId, focusItem, focusNote, noteById]);

  const focusDisplayNote = focusSingle ? focusNote || noteById.get(focusId) || null : null;
  const focusDisplayItem = focusSingle ? focusItem : null;
  const focusRawTitle = focusSingle ? getDisplayTitle(focusDisplayNote) || focusItem?.reason || "" : "";
  const focusDisplayTitle = focusSingle
    ? focusDisplayNote?.file_name ||
      formatFocusItemTitle(focusRawTitle) ||
      getNoteLabel({ ...(focusItem ?? {}), ...(focusDisplayNote ?? {}), id: focusId })
    : "";
  const focusDisplayType = focusSingle ? getFocusTypeLabel(focusDisplayNote, focusDisplayItem) : "";
  const focusDisplaySource = focusSingle ? getSourceLabel(focusDisplayItem, focusDisplayNote) : "";
  const focusDisplayPreview = focusSingle ? stripSeedPrefix(focusDisplayNote?.text_preview || "") : "";
  const focusSubtitle = focusDisplayPreview || "Choose what to do with the file";
  const focusAudioEligible = focusSingle && focusVisual?.kind === "audio" && !!focusId;
  const focusAudioSrc = focusAudioEligible ? `/api/files/${focusId}/download` : "";
  const focusImageEligible = focusSingle && focusVisual?.kind === "image" && !!focusId;
  const focusImageSrc = focusImageEligible ? getImageSrc(focusId) : "";

  const focusDisplayItems = useMemo(() => {
    if (!focusMulti) return [];
    return focusIds
      .map((id) => {
        const item = previewItems.find((entry) => entry.note_id === id) ?? null;
        const note = getFocusNote(id);
        const rawTitle = getDisplayTitle(note) || item?.reason || "";
        const title = note?.file_name || formatFocusItemTitle(rawTitle) || getNoteLabel({ ...(item ?? {}), ...(note ?? {}), id });
        const metaSource = getSourceLabel(item, note);
        const metaTime = formatShortDate(note?.created_at ?? "");
        const meta = [metaSource, metaTime].filter(Boolean).join(" | ");
        const visual = item ? getNoteVisual(item, note) : { kind: "text", icon: null };
        return { id, title, meta, visual };
      })
      .filter((entry) => entry.id);
  }, [focusIds, focusMulti, getFocusNote, previewItems]);

  const focusAudioIds = useMemo(() => {
    if (!focusMulti) return [];
    return focusIds.filter((id) => {
      const item = previewItems.find((entry) => entry.note_id === id) ?? null;
      const note = getFocusNote(id);
      if (!item && !note) return false;
      const visual = getNoteVisual((item ?? {}) as PreviewItem, note);
      return visual.kind === "audio";
    });
  }, [focusIds, focusMulti, getFocusNote, previewItems]);

  const focusAudioCurrentId = focusAudioIds[focusIndex] ?? 0;
  const focusAudioMultiSrc = focusAudioCurrentId ? `/api/files/${focusAudioCurrentId}/download` : "";

  const focusAggregate = useMemo(() => {
    if (!focusMulti) return { types: [] as Array<{ label: string; count: number }>, sources: [] as Array<{ label: string; count: number }> };
    const typeCounts = new Map<string, number>();
    const sourceCounts = new Map<string, number>();
    for (const id of focusIds) {
      const item = previewItems.find((entry) => entry.note_id === id) ?? null;
      const note = getFocusNote(id);
      const typeLabel = getFocusTypeLabel(note, item);
      const sourceLabel = getSourceLabel(item, note);
      typeCounts.set(typeLabel, (typeCounts.get(typeLabel) ?? 0) + 1);
      sourceCounts.set(sourceLabel, (sourceCounts.get(sourceLabel) ?? 0) + 1);
    }
    const types = Array.from(typeCounts.entries())
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count);
    const sources = Array.from(sourceCounts.entries())
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count);
    return { types, sources };
  }, [focusIds, focusMulti, getFocusNote, previewItems]);

  return {
    focusId,
    focusItem,
    focusCount,
    focusSingle,
    focusMulti,
    focusVisual,
    focusDisplayNote,
    focusDisplayItem,
    focusDisplayTitle,
    focusDisplayType,
    focusDisplaySource,
    focusDisplayPreview,
    focusSubtitle,
    focusAudioEligible,
    focusAudioSrc,
    focusImageEligible,
    focusImageSrc,
    focusDisplayItems,
    focusAudioIds,
    focusAudioCurrentId,
    focusAudioMultiSrc,
    focusAggregate,
  };
}
