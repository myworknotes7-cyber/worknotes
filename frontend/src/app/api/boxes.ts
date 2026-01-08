import { http } from "./http";
import { Note } from "./inbox";

export type BoxesSummary = {
  inbox: number;
  video: number;
  audio: number;
  photo: number;
  doc: number;
  linkfile: number;
  archived: number;
  deleted: number;
};

export type NotesPage = {
  items: Note[];
  total: number;
  offset: number;
  limit: number;
};

export async function getSummary(token: string) {
  return http<BoxesSummary>(`/api/boxes/summary`, {}, token);
}

export async function listBox(token: string, boxId: string, limit: number, offset: number) {
  return http<NotesPage>(`/api/boxes/${boxId}?limit=${limit}&offset=${offset}`, {}, token);
}
