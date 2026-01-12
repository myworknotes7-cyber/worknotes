# Глобальный набор тестов для локального MVP WorkNotes

Цель: прогнать полный регресс локального MVP (без Telegram-интеграции) перед релизом/мержем.

## 1) Backend (pytest)
### Установка зависимостей
```bash
cd backend
python -m venv .venv
source .venv/bin/activate   # Linux/macOS
# или
.\.venv\Scripts\Activate.ps1  # Windows PowerShell
python -m pip install -r requirements.txt
```

### Запуск
```bash
cd backend
python -m pytest -q
```

Покрытие:
- smoke по ключевым эндпоинтам
- ручной инбокс (get next + patch tags)
- autosort preview/apply/undo/needs_review
- контракты delete_all и quick autosort
- фильтры/поиск `/api/notes` (добавлен `test_notes_list_filters.py`)

## 2) Frontend (typecheck/build)
```bash
cd frontend
npm ci
npm exec -- tsc --noEmit
npm run build
```

## 3) E2E (Playwright)
Требования: запущенный backend + frontend в режиме e2e (как у вас уже настроено в package.json).

```bash
cd frontend
npm run test:e2e
```

Покрытие:
- seed + autosort + counters Home
- resolve apply
- search
- back navigation
- (добавлено) delete all data
- (добавлено) purge deleted

## 4) Мини-регресс вручную (5 минут)
- Home: глобальный поиск → /box/all?q=...
- AutoSort: preview → apply selected → undo
- Manual Inbox: next → поставить теги → убедиться, что заметка ушла из инбокса
- Корзина: delete note → purge deleted

