import { http } from "./http";

export type DocMeta = {
  id: number;
  title: string;
  kind: "pdf" | "text" | "other";
  mime: string;
  updated_at: string;
  tg_file_id?: string | null;
  has_local_content: boolean;
  size_bytes?: number | null;
  folder_id?: number | null;
};

export type DocContentResponse = {
  mode: "editable" | "readonly";
  content?: string | null;
  size_bytes?: number | null;
  version?: number | null;
};

export type DocContentUpdateBody = {
  content: string;
  version?: number | null;
};

export type DocContentUpdateResponse = {
  ok: boolean;
  version: number;
  updated_at: string;
};

export async function getDocMeta(docId: number): Promise<DocMeta> {
  return http<DocMeta>(`/api/docs/${docId}`);
}

export async function getDocContent(docId: number): Promise<DocContentResponse> {
  return http<DocContentResponse>(`/api/docs/${docId}/content`);
}

export async function updateDocContent(
  docId: number,
  body: DocContentUpdateBody
): Promise<DocContentUpdateResponse> {
  return http<DocContentUpdateResponse>(`/api/docs/${docId}/content`, {
    method: "PUT",
    body: JSON.stringify(body),
  });
}
