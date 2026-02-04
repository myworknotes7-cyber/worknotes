export function formatInboxErrorMessage(err: any, fallback: string) {
  const detail = err?.detail || err?.message;
  if (detail === "NOTE_NOT_FOUND") return "Заметка не найдена";
  return detail || fallback;
}

export function formatResolveError(err: any, resolveDomain: string) {
  const detail = err?.detail || err?.message || "";
  if (detail === "note not found" || detail === "NOTE_NOT_FOUND") return "Заметка не найдена";
  if (detail === "plan has no items") return "Нет элементов для разбора";
  if (detail === "conflict_domain_not_allowed") return "Недопустимый домен";
  if (detail === "chosen_rule_id not in chosen_domain") return "Правило не относится к выбранному домену";
  if (!resolveDomain) return "Выберите домен";
  return detail || "Не удалось применить разбор";
}
