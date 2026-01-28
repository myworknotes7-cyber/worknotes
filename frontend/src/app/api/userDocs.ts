import { http } from "./http";

export type UserDocListItem = {
  id: number;
  title: string;
  mime: string;
  updated_at: string;
  folder_id: number | null;
};

export type UserDocsResponse = {
  items: UserDocListItem[];
  total: number;
};

export type CreateUserDocBody = {
  title?: string | null;
  format: "md" | "txt";
  folder_id?: number | null;
};

export type CreateUserDocResponse = {
  id: number;
};

export type PatchUserDocBody = {
  title?: string | null;
  folder_id?: number | null;
};

export async function listUserDocs(
  token: string,
  opts: { folder_id?: number | null; q?: string; page?: number; page_size?: number } = {}
) {
  const params = new URLSearchParams();
  if (opts.folder_id !== undefined && opts.folder_id !== null) {
    params.set("folder_id", String(opts.folder_id));
  } else if (opts.folder_id === null) {
    params.set("folder_id", "0");
  }
  if (opts.q) params.set("q", opts.q);
  if (opts.page) params.set("page", String(opts.page));
  if (opts.page_size) params.set("page_size", String(opts.page_size));
  const qs = params.toString();
  const path = qs ? `/api/user-docs?${qs}` : "/api/user-docs";
  return http<UserDocsResponse>(path, {}, token);
}

export async function createUserDoc(token: string, body: CreateUserDocBody) {
  return http<CreateUserDocResponse>(
    "/api/user-docs",
    {
      method: "POST",
      body: JSON.stringify(body),
    },
    token
  );
}

export async function patchUserDoc(token: string, docId: number, body: PatchUserDocBody) {
  return http<{ ok: boolean }>(
    `/api/user-docs/${docId}`,
    {
      method: "PATCH",
      body: JSON.stringify(body),
    },
    token
  );
}

export async function deleteUserDoc(token: string, docId: number) {
  return http<{ ok: boolean }>(
    `/api/user-docs/${docId}`,
    {
      method: "DELETE",
    },
    token
  );
}
