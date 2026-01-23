# Definition of Done — Backend финальный локальный MVP
Дата: 2026-01-22

Backend считается готовым к UI-этапу, когда:

1) Добавлен seed dataset `LARGE` (и BIG/FULL), подтверждён тестом `test_seed_large.py`.
2) `backend/scripts/seed.ps1` поддерживает `-Dataset LARGE`.
3) Теги не плодят дубли по регистру (подтверждено `test_tags_normalization.py`).
4) BOM удалён из `backend/worknotes/services/note_service.py`.
5) `ignore_bulk` стабилен; желательно возвращает `updated_count`, и тест `test_ignore_bulk.py` это проверяет (если внедрено).
6) `pytest -q` проходит (или проходит MVP-набор без внешних зависимостей).

После выполнения пунктов выше можно переходить к UI-этапу: дизайн/компоненты/экраны.
