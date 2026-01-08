# WorkNotes — Telegram Mini App MVP (mobile-first)

В этом ZIP уже есть:
- Авторазбор по правилам (Видео/Аудио/Фото/Документы/Ссылки на файлы)
- “Инбокс = заметки без тегов”
- Ручной разбор по одной заметке (Тег / Pin / Архив / Удалить / Далее)
- Категории на Home (Инбокс + системные “папки”)
- Экран категории (список заметок)
- “Undo” для основных действий (тег/архив/удалить)
- Доменные правила (auto/suggest/manual) + “доменные папки” на Home

Стек:
- Frontend: React + Vite (Telegram Mini App)
- Backend: FastAPI + SQLAlchemy async
- Bot: aiogram
- DB: Postgres

## Локальный запуск
1) Скопируйте `.env.example` в `.env` и заполните BOT_TOKEN:
```bash
cp .env.example .env
```

2) Запуск:
```bash
docker compose up --build
```

3) Откройте:
- Frontend: http://localhost:5173
- Backend Swagger: http://localhost:8000/docs

4) В Telegram:
- /start → кнопка “Открыть приложение”
- пересылайте сообщения в бота → заметки попадут в БД

## Важно про файлы
Мы не храним файлы. Храним `file_id`/текст, а файлы физически остаются в Telegram.

## Деплой
Frontend: GitHub Pages (workflow `.github/workflows/frontend-pages.yml`).

Backend/Bot/DB: дешёвый VPS (Docker Compose), workflow-шаблон `.github/workflows/backend-deploy.yml`.


## Подписка Pro через Tribute (рекомендуется для RU аудитории)
В этом MVP Pro управляет доступом к “правилам доменов” и может использоваться для монетизации.

Как это устроено:
- Пользователь нажимает “Получить Pro” → открывается Tribute checkout (в Telegram или в вебе).
- После оплаты Tribute отправляет webhook на ваш backend.
- Backend активирует Pro для пользователя, используя Telegram ID из webhook-пэйлоада.

### Настройка Tribute
1) В Tribute Creator Dashboard:
- Settings → API Keys → создайте API key
- Settings → Webhooks → укажите URL:  
  `https://<ваш-api-домен>/api/webhooks/tribute`

2) Создайте Digital Product “WorkNotes Pro” (например 31 день) и возьмите его ID.

3) В `.env` на backend добавьте:
- `TRIBUTE_API_KEY=...`
- `TRIBUTE_PRO_PRODUCT_ID=12345`
- `TRIBUTE_PRO_DAYS=31`

4) Проверка локально:
- Поднимите backend публично через tunnel (например, ngrok) и пропишите webhook URL в Tribute.

### Примечания
- Для webhooks обязателен HTTPS и публичный доступ к backend.
- Подпись webhook проверяется по `trbt-signature` (HMAC-SHA256 от тела запроса).


## Прод деплой (дёшево): SQLite + Docker + Docker Hub

- Данные хранятся в SQLite файле внутри Docker volume `worknotes_data`.
- Для деплоя собираем и пушим backend-образ в Docker Hub (workflow `dockerhub-backend.yml`).
- На сервере используем `docker-compose.prod.yml` и `docker compose pull && up -d`.

## Dev seed (DEV mode)
- POST `/api/dev/token` -> returns dev access token
- POST `/api/dev/seed?reset=1` (requires Authorization: Bearer <token>)
