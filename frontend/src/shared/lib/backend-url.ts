export function backendUrl(path: string): string {
  const base = "http://localhost:8000";
  return `${base}${path}`;
}
