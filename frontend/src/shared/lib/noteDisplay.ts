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
  let next = value;
  next = next.replace(/^\[[^\]]+\]\s*/i, "");
  next = next.replace(/^(seed|debug|test)\s*[:\-]\s*/i, "");
  next = next.replace(
    /^(image drop|backup archive|voice memo file|invoice from finance|contract draft)\s*[:\-]\s*/i,
    ""
  );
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
