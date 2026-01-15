import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import AppShell from "../components/AppShell";
import ToastUndo from "../components/ToastUndo";
import { inboxAutoSort, previewAutoSort, undoAutoSort } from "../api/inbox";
import { Button, Card } from "../../ui/primitives";
import { EmptyState, ErrorState, LoadingCard } from "../../ui/feedback";

type PreviewItem = {
  note_id?: number | null;
  matched_rule?: { rule_id?: number | null } | null;
  selected_rule_id?: string | number | null;
  conflict_reason?: "MULTI_DOMAIN" | "MULTI_RULE" | "CONFLICT_TAGS" | null;
  needs_review?: boolean;
};

const LAST_AUTOSORT_RUN_KEY = "lastAutoSortRunId";

function isManualCandidate(item: PreviewItem): boolean {
  const noRule = item.matched_rule?.rule_id == null && item.selected_rule_id == null;
  return noRule || item.conflict_reason != null || item.needs_review === true;
}

export default function AutoSort({ token }: { token: string }) {
  const nav = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [applyBusy, setApplyBusy] = useState(false);
  const [undoBusy, setUndoBusy] = useState(false);
  const [toastOpen, setToastOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState("");
  const [leftoversCount, setLeftoversCount] = useState<number | null>(null);
  const [leftoversBusy, setLeftoversBusy] = useState(false);
  const [leftoversError, setLeftoversError] = useState<string | null>(null);

  const [lastRunId, setLastRunId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(LAST_AUTOSORT_RUN_KEY);
    } catch {
      return null;
    }
  });

  const section = useMemo(() => {
    return searchParams.get("section") === "history" ? "history" : "main";
  }, [searchParams]);

  function setSection(next: "main" | "history") {
    const sp = new URLSearchParams(searchParams);
    if (next === "history") sp.set("section", "history");
    else sp.delete("section");
    setSearchParams(sp, { replace: true });
  }

  async function loadLeftovers() {
    if (!token) return;
    setLeftoversBusy(true);
    setLeftoversError(null);
    try {
      const res = await previewAutoSort(token, { include_tagged: false, include_ignored: false });
      const items = (res?.items ?? []) as PreviewItem[];
      const manualCount = items.filter(isManualCandidate).length;
      setLeftoversCount(manualCount);
    } catch (e: any) {
      setLeftoversError(e?.message ?? "Не удалось загрузить ручную очередь");
      setLeftoversCount(null);
    } finally {
      setLeftoversBusy(false);
    }
  }

  useEffect(() => {
    if (section === "main") {
      void loadLeftovers();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section, token]);

  async function onApplyAll() {
    if (!token || applyBusy) return;
    setApplyBusy(true);
    try {
      const res = await inboxAutoSort(token);
      const applied = Number(res.applied_count ?? res.total ?? 0);
      setToastMsg(`Применено к ${Number.isFinite(applied) ? applied : 0} заметкам.`);
      setToastOpen(true);
      const runId = res.run_id ?? null;
      try {
        if (runId) localStorage.setItem(LAST_AUTOSORT_RUN_KEY, runId);
        else localStorage.removeItem(LAST_AUTOSORT_RUN_KEY);
      } catch {
        // ignore storage issues
      }
      setLastRunId(runId);
      await loadLeftovers();
    } catch (e: any) {
      setToastMsg(e?.message ?? "Не удалось выполнить авторазбор");
      setToastOpen(true);
    } finally {
      setApplyBusy(false);
    }
  }

  async function onUndo() {
    if (!token || !lastRunId || undoBusy) return;
    setUndoBusy(true);
    try {
      const res = await undoAutoSort(token, lastRunId);
      const undone = Number(res.undone_count ?? 0);
      setToastMsg(`Откат выполнен: ${undone}`);
      setToastOpen(true);
      try {
        localStorage.removeItem(LAST_AUTOSORT_RUN_KEY);
      } catch {
        // ignore storage issues
      }
      setLastRunId(null);
      await loadLeftovers();
    } catch (e: any) {
      setToastMsg(e?.message ?? "Не удалось откатить авторазбор");
      setToastOpen(true);
    } finally {
      setUndoBusy(false);
    }
  }

  return (
    <AppShell title="Авторазбор" back backFallback="/">
      <div className="col">
        <div className="row" style={{ gap: 10 }}>
          <Button variant={section === "main" ? "primary" : "secondary"} onClick={() => setSection("main")}>
            Авторазбор
          </Button>
          <Button variant={section === "history" ? "primary" : "secondary"} onClick={() => setSection("history")}>
            История
          </Button>
        </div>

        {section === "main" ? (
          <Card className="p-4">
            <div style={{ fontWeight: 800 }}>Быстрый авторазбор</div>
            <div className="small muted" style={{ marginTop: 6 }}>
              Один клик применяет все правила сразу. Предпросмотр доступен в ручной очереди.
            </div>

            <div className="row" style={{ gap: 8, marginTop: 12, flexWrap: "wrap" }}>
              <Button data-testid="autosort-run" variant="primary" onClick={onApplyAll} disabled={applyBusy}>
                {applyBusy ? "Запускаем..." : "Авторазбор"}
              </Button>

              {leftoversCount != null && leftoversCount > 0 ? (
                <Button data-testid="autosort-open-manual" onClick={() => nav("/inbox/manual")}>
                  Ручной разбор{" "}
                  <span data-testid="autosort-leftovers-count" style={{ marginLeft: 6 }}>
                    {leftoversCount}
                  </span>
                </Button>
              ) : null}
            </div>

            {leftoversBusy ? <LoadingCard message="Проверяем остатки..." /> : null}
            {!leftoversBusy && leftoversError ? (
              <ErrorState title="Не удалось загрузить" message={leftoversError} actionLabel="Повторить" onAction={() => void loadLeftovers()} />
            ) : null}
            {!leftoversBusy && !leftoversError && leftoversCount === 0 ? (
              <EmptyState title="Ручная очередь пуста" hint="Все элементы разобраны автоматически." />
            ) : null}
          </Card>
        ) : (
          <Card className="p-4">
            <div style={{ fontWeight: 800 }}>История</div>
            <div className="small muted" style={{ marginTop: 6 }}>
              {lastRunId ? `Последний запуск: ${lastRunId}` : "Последний запуск: -"}
            </div>
            <Button
              data-testid="autosort-undo"
              variant="primary"
              onClick={onUndo}
              disabled={!lastRunId || undoBusy || !token}
              style={{ marginTop: 12 }}
            >
              Откатить последний запуск
            </Button>
          </Card>
        )}

        <ToastUndo
          open={toastOpen}
          message={toastMsg}
          onClose={() => setToastOpen(false)}
          onUndo={lastRunId ? () => void onUndo() : undefined}
          undoLabel="Undo"
          disableUndo={!lastRunId || undoBusy}
        />
      </div>
    </AppShell>
  );
}
