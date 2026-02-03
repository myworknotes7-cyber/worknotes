import { http } from "./http";

export type NoteFolder = {
  id: number;
  name: string;
  matcher_type: "domain" | "file_ext" | "mime";
  matcher_value: string;
  created_at: string;
};

export type ListFoldersResponse = { items: NoteFolder[] };

export type CreateFolderBody = {
  name: string;
  matcher_type: NoteFolder["matcher_type"];
  matcher_value: string;
};

export type PatchFolderBody = Partial<CreateFolderBody> & { name?: string };

export async function listFolders(token: string): Promise<NoteFolder[]> {
  const res = await http<ListFoldersResponse>("/api/folders", {}, token);
  return res.items ?? [];
}

export async function createFolder(token: string, body: CreateFolderBody): Promise<NoteFolder> {
  return http<NoteFolder>(
    "/api/folders",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
    token
  );
}

export async function patchFolder(token: string, id: number, body: PatchFolderBody): Promise<NoteFolder> {
  return http<NoteFolder>(
    `/api/folders/${id}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
    token
  );
}

export async function deleteFolder(token: string, id: number): Promise<{ ok: boolean; unassigned_notes: number }>{
  return http<{ ok: boolean; unassigned_notes: number }>(
    `/api/folders/${id}`,
    { method: "DELETE" },
    token
  );
}

export async function moveNoteToFolder(
  token: string,
  noteId: number,
  folderId: number | null
): Promise<void> {
  await http(
    `/api/notes/${noteId}/move-to-folder`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ folder_id: folderId }),
    },
    token
  );
}
