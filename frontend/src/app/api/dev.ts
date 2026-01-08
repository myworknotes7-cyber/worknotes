import { http } from "./http";

export async function devSeed(token: string, reset: boolean): Promise<any> {
  const qp = reset ? "reset=1" : "reset=0";
  return http(`/api/dev/seed?${qp}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
}
