import { http } from "./http";

export type UserRules = {
  auto_video: boolean;
  auto_audio: boolean;
  auto_photo: boolean;
  auto_document: boolean;
  auto_link_files: boolean;
  link_file_exts: string[];
};

export async function getRules(token: string) {
  return http<UserRules>(`/api/me/rules`, {}, token);
}

export async function setRules(token: string, rules: UserRules) {
  return http<UserRules>(`/api/me/rules`, { method: "PUT", body: JSON.stringify(rules) }, token);
}
