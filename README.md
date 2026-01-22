# WorkNotes Global E2E Runner (Windows)

Этот архив содержит готовые PowerShell-скрипты, которые заменяют “one-liner” и устраняют проблемы:
- кавычечный ад и обрезания команд
- “тишина” и непонятно, где застряло
- ручные проверки readiness
- некорректные остановки процессов
- нестабильность запуска E2E

## Куда положить файлы
1) В корень репозитория WorkNotes создать папку `scripts/` (если её нет).
2) Положить туда файлы:
- `scripts/e2e-run.ps1`
- `scripts/e2e-stop.ps1`

Скрипты рассчитаны на структуру:
- `<repo>/backend`
- `<repo>/frontend`

## Быстрый запуск (рекомендуется)
Из корня репозитория:

```powershell
powershell.exe -ExecutionPolicy Bypass -File scripts\e2e-run.ps1
```

Что сделает скрипт:
1) (опционально) `npm ci`/`npm install` во frontend
2) `npx playwright --version` + `npx playwright install`
3) освобождение портов 8000/5173
4) старт backend + frontend
5) ожидание readiness:
   - http://127.0.0.1:8000/api/health
   - http://127.0.0.1:5173/
6) запуск наборов:
   - smoke (обязательно)
   - regression
   - perf
7) печать exit-кодов
8) teardown (гасит процессы) — если не указан `-KeepRunning`

## Параметры
- Запуск только smoke:
```powershell
powershell.exe -ExecutionPolicy Bypass -File scripts\e2e-run.ps1 -Suites smoke
```

- Smoke + regression:
```powershell
powershell.exe -ExecutionPolicy Bypass -File scripts\e2e-run.ps1 -Suites smoke,regression
```

- Не ставить зависимости и браузеры (если уже поставлены):
```powershell
powershell.exe -ExecutionPolicy Bypass -File scripts\e2e-run.ps1 -SkipInstall
```

- Оставить backend/frontend запущенными после тестов:
```powershell
powershell.exe -ExecutionPolicy Bypass -File scripts\e2e-run.ps1 -KeepRunning
```

- Остановить запущенные процессы:
```powershell
powershell.exe -ExecutionPolicy Bypass -File scripts\e2e-stop.ps1
```

## Где смотреть логи
Скрипт пишет состояние и логи в:
- `.dev\e2e-pids.json` — PID процессов и пути к логам
- `.dev\logs\backend-*.log`
- `.dev\logs\frontend-*.log`

Если readiness не проходит — открывай `.dev\logs\*-err.log`.

## Важное
1) Если в `frontend/package.json` скрипты используют `playwright ...` напрямую, лучше заменить на `npx playwright ...` для стабильности.
2) Если smoke падает — скрипт по умолчанию останавливает дальнейшие наборы (экономит время).

NOTE (2026-01-22): Use Node.js LTS 22.x (preferred) or 20.x. Node 24+ is not supported due to Rollup native module errors (@rollup/rollup-win32-x64-msvc).
