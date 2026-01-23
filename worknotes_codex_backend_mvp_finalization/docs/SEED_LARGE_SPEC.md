# Спецификация seed dataset LARGE (для UI-разработки)
Дата: 2026-01-22

## Зачем нужен LARGE
Для UI-этапа нужны “живые” объёмы данных, чтобы:
- `/process` имел достаточную очередь для selection/bulk,
- `/auto-sort` показывал реальный preview по доменам/правилам,
- Home/Boxes/Tags/Archived/Deleted были наполнены и полезны.

## Как запускать
### Через API
1) `POST /api/dev/token`
2) `POST /api/dev/seed?reset=1&dataset=LARGE` (Authorization: Bearer <token>)

### Через PowerShell
```powershell
.ackend\scripts\seed.ps1 -Dataset LARGE
```

## Минимальные требования к данным (пороги)
- Inbox (active без тегов): >= 50
- Inbox link-заметки с URL по доменам: >= 150
- System boxes (active, tagged):
  - #video >= 10
  - #audio >= 10
  - #photo >= 10
  - #doc >= 10
  - #linkfile >= 10
- Archived >= 1
- Deleted >= 1
- Pinned >= 1 (active)
- Needs-review/конфликты: >= 3 заметки с несколькими доменами в тексте
- User tags: >= 10 тегов (например #work/#todo/#read/#devops/#k8s/#design/#bug/#mvp/#plan/#docs)

## Рекомендуемый объём
- 400–900 заметок всего (достаточно для разработки, но не “тяжело”).

## Проверка после seed
- `GET /api/boxes/summary` → счётчики не нулевые по ключевым секциям
- `POST /api/inbox/auto_sort/preview` → план не пустой
- `GET /api/tags` → есть пользовательские теги
