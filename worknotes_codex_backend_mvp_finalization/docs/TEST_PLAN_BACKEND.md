# План тестирования backend (локальный MVP)
Дата: 2026-01-22

## Установка и запуск тестов (Windows / PowerShell)
Из папки `backend`:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt

pytest -q
```

## Быстрый sanity-набор после изменений
```powershell
pytest -q `
  backend/tests/test_smoke_endpoints.py `
  backend/tests/test_autosort_flow.py `
  backend/tests/test_autosort_needs_review.py `
  backend/tests/test_ignore_bulk.py `
  backend/tests/test_seed_large.py `
  backend/tests/test_tags_normalization.py
```

## Старые тесты, которые должны оставаться зелёными
(Запускать `pytest -q` целиком — предпочтительно. Ниже ориентир по ключевым.)
- `backend/tests/test_smoke_endpoints.py`
- `backend/tests/test_autosort_engine.py`
- `backend/tests/test_autosort_flow.py`
- `backend/tests/test_autosort_needs_review.py`
- `backend/tests/test_autosort_quick_contract.py`
- `backend/tests/test_manual_inbox_flow.py`
- `backend/tests/test_notes_list_filters.py`
- `backend/tests/test_observed_patterns.py`
- `backend/tests/test_delete_all_contract.py`
- `backend/tests/test_ignore_bulk.py` (обновится при updated_count)

## Новые тесты, которые нужно добавить
- `backend/tests/test_seed_large.py`
- `backend/tests/test_tags_normalization.py`

## Примечания
- Если есть тесты, которые зависят от внешних условий (например Telegram WebApp auth), их можно запускать отдельно/при настроенном окружении. Для локального MVP цель — чтобы остальной набор был зелёным.
