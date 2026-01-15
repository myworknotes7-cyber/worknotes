export function backendUrl(path: string): string {
  const backend = (process.env.BACKEND_URL || "").replace(/\/$/, "");
  if (!backend) return path;
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${backend}${normalized}`;
}
