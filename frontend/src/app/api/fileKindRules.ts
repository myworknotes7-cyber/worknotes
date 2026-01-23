import { http } from "./http";

export type FileKindRuleIn = {
  file_kind: string;
  action?: "move_to_domain" | "move_to_inbox" | "delete";
  target_id: string;
};

export type FileKindRuleOut = {
  id: number;
  file_kind: string;
  action: "move_to_domain" | "move_to_inbox" | "delete";
  target_id: string;
  created_at: string;
};

export async function createFileKindRule(token: string, body: FileKindRuleIn) {
  return http<FileKindRuleOut>(
    "/api/me/file_kind_rules",
    {
      method: "POST",
      body: JSON.stringify({
        action: "move_to_domain",
        ...body,
      }),
    },
    token
  );
}
