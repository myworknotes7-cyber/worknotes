import { http } from "./http";

export type UserFolder = {
  id: number;
  name: string;
  sort_order: number;
};

export type UserFoldersResponse = {
  items: UserFolder[];
};

export type DeleteFolderResponse = {
  ok: boolean;
  unassigned_docs: number;
};

export async function listUserFolders(token: string) {
  return http<UserFoldersResponse>("/api/user-folders", {}, token);
}

export async function createUserFolder(token: string, name: string) {
  return http<UserFolder>(
    "/api/user-folders",
    {
      method: "POST",
      body: JSON.stringify({ name }),
    },
    token
  );
}

export async function renameUserFolder(token: string, id: number, name: string) {
  return http<UserFolder>(
    `/api/user-folders/${id}`,
    {
      method: "PATCH",
      body: JSON.stringify({ name }),
    },
    token
  );
}

export async function deleteUserFolder(token: string, id: number) {
  return http<DeleteFolderResponse>(
    `/api/user-folders/${id}`,
    {
      method: "DELETE",
    },
    token
  );
}
