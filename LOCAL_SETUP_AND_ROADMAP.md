# WorkNotes MVP (SQLite + Docker) — локальный запуск и план работ

Дата: 2026-01-08

## 1) На каком этапе сейчас MVP

На текущем этапе MVP уже **функционально завершён для тестирования**:

- Backend+Bot работают на **SQLite** (один файл БД в Docker volume, общий для `api` и `bot`).
- Авторизация:
  - через Telegram Mini App (`/api/auth/telegram-webapp`),
  - либо **DEV-режим** без Telegram (`/api/dev/token`) — удобно для локальной разработки.
- Доменные правила + папки на Home:
  - режимы `auto / suggest / manual`,
  - pinned-домены на Home,
  - лимиты **Free enforced сервером** (2 правила, auto запрещён, pinned=1) → ответ **402**.
- Подписка/оплата Tribute:
  - `GET /api/me/subscription`
  - `GET /api/billing/tribute/links`
  - `POST /api/webhooks/tribute` (приём вебхука, проверка подписи).
- Paywall UX в Mini App:
  - при **402** фронт переводит на экран **/pro** с причиной и ссылками оплаты.
- Pro-фича **Bulk actions**:
  - backend: `POST /api/notes/bulk` (Pro-only),
  - frontend: multi-select в Box/TagBox (bulk archive, bulk add-tag).

Это означает: вы можете **поднять проект локально**, нагенерировать тестовые заметки, прогнать весь UX, а затем итеративно допиливать.

---

## 2) Требования на машине разработчика

- Docker + Docker Compose plugin  
  Проверка:
  ```bash
  docker --version
  docker compose version
  ```
- Node.js 18+ (для frontend)  
  Проверка:
  ```bash
  node -v
  npm -v
  ```

---

## 3) Как поднять локально (быстрый старт)

### Шаг 1. Распаковать проект
Распакуйте ZIP в любую папку, например:
```bash
mkdir -p ~/worknotes
cd ~/worknotes
unzip worknotes_mvp_sqlite_dockerhub_updated.zip
```

### Шаг 2. Создать `.env`
В корне проекта (рядом с `docker-compose.yml`) создайте файл `.env`:

```bash
cp .env.example .env
```

Минимально обязательные поля для локального старта:
- `JWT_SECRET`
- `BOT_TOKEN` (если хотите тестировать бот реальными сообщениями из Telegram; иначе можно пока оставить заглушку)
- `MINIAPP_URL=http://localhost:5173`

### Шаг 3. Поднять backend + bot в Docker
Из корня проекта:
```bash
docker compose up --build
```

Ожидаемо:
- API поднимется на `http://localhost:8000`
- Swagger: `http://localhost:8000/docs`

Проверка health:
```bash
curl -s http://localhost:8000/api/health && echo
```

Остановка:
```bash
docker compose down
```

Полный сброс БД (удалит SQLite файл в volume):
```bash
docker compose down -v
```

---

## 4) Поднять фронт локально (Vite)

Откройте новый терминал:

```bash
cd frontend
npm install
npm run dev
```

Ожидаемо:
- Frontend: `http://localhost:5173`

Важно:
- Если открыть фронт просто в браузере (не из Telegram), логин пойдёт через **DEV token** (`/api/dev/token`).
- DEV token доступен только при `DEV_MODE=1` (по умолчанию в `docker-compose.yml` уже включено).

---

## 5) Как быстро нагенерировать тестовые заметки (без Telegram)

Так как UI рассчитан на наличие данных, удобно засеять БД тестовыми заметками для DEV-пользователя
(он создаётся на `/api/dev/token` с `tg_user_id=999000111`).

### Вариант A (рекомендовано): seed через `docker compose exec`
В отдельном терминале, из корня проекта:

```bash
docker compose exec api python - <<'PY'
import asyncio
from sqlalchemy import select
from worknotes.db.session import SessionLocal
from worknotes.db.models import User, Note

DEV_TG = 999000111

async def main():
    async with SessionLocal() as s:
        # user должен уже существовать после захода на фронт (или вызова /api/dev/token)
        u = (await s.execute(select(User).where(User.tg_user_id==DEV_TG))).scalars().first()
        if not u:
            print("DEV user not found. Open frontend once or call /api/dev/token, then retry.")
            return

        samples = [
            ("text", "Тестовая заметка #1 — просто текст"),
            ("text", "Тестовая заметка #2 — ссылка https://example.com/abc"),
            ("text", "Тестовая заметка #3 — ещё одна ссылка https://github.com/"),
            ("doc",  "Документ (эмуляция) file_id=FAKE_DOC"),
            ("photo","Фото (эмуляция) file_id=FAKE_PHOTO"),
        ]

        for t, txt in samples:
            n = Note(user_id=u.id, type=t, text=txt, file_id=None)
            s.add(n)
        await s.commit()
        print(f"Inserted {len(samples)} notes for user_id={u.id}")

asyncio.run(main())
PY
```

После этого:
- откройте `http://localhost:5173`,
- перейдите в Inbox/Boxes,
- проверьте ручной разбор, теги, архив, удаление, bulk actions.

---

## 6) End-to-end тест через Telegram (бот + Mini App)

### 6.1 Подготовить Telegram-бота
1) Создайте бота через **@BotFather** → получите `BOT_TOKEN`.
2) В `.env` укажите:
   - `BOT_TOKEN=...`
   - `MINIAPP_URL=...`

### 6.2 Локально Mini App в Telegram
Telegram Mini App должен открываться по **https** и быть доступен из интернета.
Для локального теста есть два варианта:

- Вариант 1 (проще): фронт пока тестируйте в браузере по `http://localhost:5173` (DEV token), а бот — отдельно.
- Вариант 2 (полный E2E): поднимите туннель (Cloudflare Tunnel / ngrok), чтобы получить https URL на ваш Vite.

Пример логики:
- Vite (`localhost:5173`) → туннель → `https://xxxxx.trycloudflare.com`
- этот URL ставите как `MINIAPP_URL` и в BotFather (menu button / web app URL).

После этого:
- в Telegram откройте Mini App,
- отправьте сообщения боту (текст/ссылки/файлы),
- проверьте что заметки появляются в Inbox и авторазбор работает.

---

## 7) Как тестировать paywall и Pro

### 7.1 Тестировать Free-лимиты
В Free режиме (по умолчанию `PRO_BYPASS=0`):
- попробуйте:
  - создать 3-е доменное правило,
  - включить `mode=auto`,
  - поставить pinned > 1,
  - выполнить bulk actions.
Ожидаемо: backend вернёт **402**, фронт покажет экран **Pro**.

### 7.2 Временно включить Pro всем (для разработки)
В `.env` установите:
```env
PRO_BYPASS=1
```
Перезапустите docker:
```bash
docker compose down
docker compose up --build
```

---

## 8) Что планируем сделать дальше (roadmap)

### P0 — обязательно перед “публичным” запуском
1) **Обновить проектную документацию** (README) под SQLite + новые фичи.
2) **Reverse proxy + HTTPS** на VPS:
   - Caddy или Nginx,
   - проброс `/api` на backend,
   - обязательное условие для стабильных webhooks Tribute.
3) **Надёжная конфигурация Tribute webhook**:
   - логирование входящих событий,
   - идемпотентность (не применять один и тот же event дважды),
   - алерты/метрики по ошибкам вебхука.
4) Минимальный “production hardening”:
   - ограничение CORS на домены Pages,
   - rate limit на webhook endpoints,
   - health/readiness + перезапуск контейнеров.

### P1 — “продающие” улучшения (конверсия и retention)
1) **Поиск** по заметкам (минимально — LIKE по SQLite, дальше FTS5).
2) Улучшенный onboarding:
   - короткий интро-экран,
   - “как пересылать в бота”,
   - “что такое auto/suggest/manual”.
3) Улучшения bulk:
   - bulk delete/restore,
   - bulk move-to-tag (в одну команду).
4) Экспорт данных (CSV/JSON) для Pro.

### P2 — инженерные улучшения
- логирование структурированное (uvicorn + json),
- тесты на критические сервисы (billing/domain_rules),
- простая аналитика событий (без тяжёлой инфраструктуры).

---

## 9) Рекомендуемый dev-цикл (как удобно развивать)

- Backend/bot: держите `docker compose up` постоянно, смотрите логи в консоли.
- Frontend: `npm run dev` с hot reload.
- Если меняете backend-код и хотите применить изменения:
  - быстрый путь: пересобрать контейнер
    ```bash
    docker compose up --build
    ```
  - более “девовый” путь: вынести backend на запуск на хосте (uvicorn) — можно сделать отдельным `docker-compose.dev.yml`, если захотите.

---

Если вы скажете, какой режим тестирования вам нужен прямо сейчас:
- **только браузер (DEV token)** или
- **полный E2E через Telegram Mini App**,

я под этот режим добавлю точные команды для туннеля/настроек BotFather и чек-лист “что должно щёлкать” при проверке.
