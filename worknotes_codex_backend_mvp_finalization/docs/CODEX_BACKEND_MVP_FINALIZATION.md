# Codex Plan — Финализация Backend MVP (локально)
Дата: 2026-01-22

## Контекст
- Проект: WorkNotes (backend FastAPI + SQLite).
- Цель: довести backend до состояния “финальный локальный MVP”, после чего переходим к UI-этапу.
- Прод-безопасность, оплаты/вебхуки/прод-конфиг НЕ делаем в этой итерации (отдельным днём позже).
- Изменения делать минимальными, локальными, проверяемыми тестами.

## Текущее состояние (по обновлённому репозиторию)
- Основной цикл заметок и авторазбора реализован: notes/tags/boxes + auto-sort preview/apply/undo/resolve + ignore.
- Добавлен endpoint `POST /api/inbox/auto_sort/ignore_bulk` и backend тест `backend/tests/test_ignore_bulk.py`.
- Доменные правила (CRUD) и observed patterns присутствуют.
- Dev seed есть, но “богатого” dataset для UI-разработки (LARGE) пока нет.

## Цели этой итерации (что нужно сделать)
1) Добавить “большой seed” dataset `LARGE` (синонимы: BIG/FULL) для разработки и тестирования UI.
2) Устранить возможность плодить дубли тегов по регистру (case-insensitive get_or_create).
3) Убрать BOM (UTF-8 BOM) из `backend/worknotes/services/note_service.py`.
4) (Рекомендовано) улучшить контракт `ignore_bulk`: возвращать `updated_count`.
5) Добавить/обновить тесты, чтобы всё закрепить.

---

## Шаг 1 — Большой seed dataset: LARGE/BIG/FULL
### Где менять
- `backend/worknotes/dev/seed.py`

### Что сделать
- Добавить функцию `seed_large(user_id: int, reset: bool = False) -> dict`.
- Расширить переключатель в `seed_user(...)`:
  - `dataset` начинается с `NR` → текущая логика (`seed_needs_review`).
  - `dataset` в `{"LARGE","BIG","FULL"}` → `seed_large`.
  - иначе → текущий дефолтный seed.

### Требования к данным (минимальные)
`seed_large` должен создавать:
- >= 50 активных inbox заметок БЕЗ тегов (материал для `/process`).
- >= 150 активных inbox заметок с URL по доменам (материал для `/auto-sort/preview` и доменных правил).
- Ненулевые “коробки”: `#video`, `#audio`, `#photo`, `#doc`, `#linkfile` (по 10+ шт).
- Ненулевые `archived` и `deleted`.
- Несколько pinned (активных).
- Несколько “конфликтных” заметок с несколькими доменами (для needs-review).
- Набор пользовательских тегов (10+), чтобы `/api/tags` и TagBox были полезны.

### Контракт seed
- Endpoints:
  - `POST /api/dev/seed?reset=1` — как сейчас.
  - `POST /api/dev/seed?reset=1&dataset=LARGE` — новый.
- Ответ seed: аналогично существующим seeds (dict с created/updated/totals, либо совместимый формат, чтобы не ломать скрипты/тесты).

### Тест (обязателен)
- Добавить `backend/tests/test_seed_large.py`:
  - получить dev token,
  - вызвать seed reset LARGE,
  - вызвать `/api/boxes/summary`,
  - проверить пороги по счетчикам (см. выше),
  - опционально: вызвать `/api/inbox/auto_sort/preview` и проверить, что plan не пустой.

---

## Шаг 2 — Seed-скрипт PowerShell: поддержка dataset
### Где менять
- `backend/scripts/seed.ps1`

### Что сделать
- Добавить параметр `-Dataset`.
- Формировать URL:
  - базовый: `/api/dev/seed?reset=1`
  - если Dataset задан → `&dataset=<Dataset>`

### Ручная проверка
```powershell
.ackend\scripts\seed.ps1 -Dataset LARGE
```

---

## Шаг 3 — Нормализация тегов: анти-дубли по регистру
### Где менять
- `backend/worknotes/services/note_service.py`
  - функция `_get_or_create_tag(...)`

### Что сделать (без миграций БД)
- При создании/поиске тега:
  1) нормализовать имя: trim, добавить `#` если нет, запретить пустое, max len (как сейчас).
  2) сначала искать exact match `Tag.name == name`.
  3) если не найден — искать case-insensitive match в пределах пользователя:
     - `lower(Tag.name) == lower(name)`
  4) если найден — использовать существующий тег и НЕ создавать новый.
  5) иначе создать новый тег.

### Новый тест (обязателен)
- `backend/tests/test_tags_normalization.py`
  - seed reset,
  - выбрать любую заметку,
  - добавить тег “Work” (без `#` или с `#`),
  - добавить тег “work”,
  - проверить, что:
    - тег у пользователя один (по смыслу),
    - у заметки тег не дублируется,
    - `/api/tags` не содержит оба варианта.

---

## Шаг 4 — Убрать BOM из note_service.py
### Где менять
- `backend/worknotes/services/note_service.py`

### Что сделать
- Пересохранить файл как UTF-8 без BOM (убрать первые байты EF BB BF).

### Почему это важно
- BOM иногда ломает линтеры/диффы и создаёт “шум” в изменениях.

---

## Шаг 5 (рекомендовано) — Улучшить ответ ignore_bulk: updated_count
### Где менять
- `backend/worknotes/api_main.py` — handler `POST /api/inbox/auto_sort/ignore_bulk`
- при необходимости: `backend/worknotes/services/note_service.py` (чтобы методы возвращали count)

### Что сделать
- Возвращать `{
    "ok": true,
    "updated_count": N
  }` где `N` = число обработанных note_ids (валидных и принадлежащих пользователю).

### Обновить тест
- `backend/tests/test_ignore_bulk.py`:
  - проверять наличие `updated_count` и корректность значения.

---

## Что НЕ делать
- Не внедрять прод-безопасность и startup self-check.
- Не менять существующие контрактные эндпоинты (кроме расширения ответа ignore_bulk, если делаете шаг 5).
- Не делать большие рефакторинги.

---

## Deliverables от Codex
1) Изменённые файлы (список).
2) Добавленные тесты: `test_seed_large.py`, `test_tags_normalization.py` (и обновление `test_ignore_bulk.py` если делаете updated_count).
3) Команды, которыми вы запускали тесты, и результат.
