# Codex Prompt (короткий, но жёсткий)

У тебя есть архив `WORKNOTES_E2E_GLOBAL_RUNNER.zip` с готовыми скриптами:
- scripts/e2e-run.ps1
- scripts/e2e-stop.ps1

Задача:
1) Добавь эти файлы в репозиторий WorkNotes в папку `scripts/`.
2) Убедись, что запуск:
   `powershell.exe -ExecutionPolicy Bypass -File scripts\e2e-run.ps1`
   проходит bootstrap -> sanity -> smoke (минимум).
3) Если `frontend/package.json` вызывает `playwright` напрямую — замени на `npx playwright`.
4) Не “чинить” тесты, пока не подтверждено, что Playwright установлен и доступен (npx playwright --version).
5) По итогу выдай:
   - что зелёное/что красное
   - список изменений и почему
   - где лежат артефакты Playwright и логи backend/frontend
