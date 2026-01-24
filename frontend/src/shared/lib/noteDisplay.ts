export type DisplayNote = {
  id?: number;
  note_id?: number;
  file_name?: string | null;
  fileName?: string | null;
  title?: string | null;
  text_preview?: string | null;
  textPreview?: string | null;
};

function stripMarkers(value: string): string {
  let next = value.trim();
  next = next.replace(/^\s*\[[^\]]*seed[^\]]*\]\s*/i, "");
  next = next.replace(/^\s*seed\b[\s:.-]*/i, "");
  next = next.replace(/\[[^\]]*seed[^\]]*\]\s*/ig, "");
  const colonIndex = next.lastIndexOf(":");
  if (colonIndex !== -1) {
    const after = next.slice(colonIndex + 1).trim();
    if (after) return after;
  }
  return next.trim();
}

export function getDisplayTitle(note: DisplayNote | null): string {
  if (!note) return "";
  const fileName = note.file_name || note.fileName || "";
  if (fileName) return fileName;

  const rawTitle = note.title || note.text_preview || note.textPreview || "";
  const cleaned = stripMarkers(rawTitle.trim());
  if (cleaned) return cleaned;

  const noteId = note.id ?? note.note_id;
  return noteId ? `Заметка #${noteId}` : "Заметка";
}
