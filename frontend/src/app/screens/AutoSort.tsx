import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import AppShell from "../components/AppShell";
import ToastUndo from "../components/ToastUndo";
import { applyAutoSort, previewAutoSort, undoAutoSort } from "../api/inbox";

type Section = "preview" | "history";

type PreviewItemRule = {
  rule_id?: number | null;
  name?: string | null;
  domain?: string | null;
};

type PreviewCandidateRule = {
  rule_id?: string | null;
  title?: string | null;
  match_domain?: string | null;
  tags?: string[];
};

type PreviewItem = {
  note_id?: number | null;
  detected_urls?: string[] | null;
  primary_domain?: string | null;
  candidates_domains?: string[];
  candidate_rules?: PreviewCandidateRule[];
  matched_rule?: PreviewItemRule | null;
  tags_to_add?: string[];
  confidence?: number;
  conflict_reason?: "MULTI_DOMAIN" | "MULTI_RULE" | "CONFLICT_TAGS" | null;
  explanations?: string[];
  needs_review?: boolean;
  reason?: string;
};

type PreviewSummary = {
  ready: number;
  needs_review: number;
  no_changes: number;
};

type PreviewResponse = {
  plan_id: string;
  created_at: string;
  items: PreviewItem[];
  summary: PreviewSummary;
};

type Group = {
  key: string;
  items: PreviewItem[];
};

function groupItems(items: PreviewItem[]): Group[] {
  const groups = new Map<string, PreviewItem[]>();
  for (const item of items) {
    const key =
      item.matched_rule?.name ||
      item.primary_domain ||
      "Без правила";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(item);
  }
  return Array.from(groups.entries()).map(([key, groupItems]) => ({
    key,
    items: groupItems,
  }));
}

export default function AutoSort({ token }: { token: string }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [undoBusy, setUndoBusy] = useState(false);
  const [applyBusy, setApplyBusy] = useState(false);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [toastOpen, setToastOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState("");
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Record<number, true>>({});
  const [lastRunId, setLastRunId] = useState<string>(() => {
    try {
      return localStorage.getItem("lastAutoSortRunId") ?? "";
    } catch {
      return "";
    }
  });

  const section = useMemo<Section>(() => {
    return searchParams.get("section") === "history" ? "history" : "preview";
  }, [searchParams]);
  const runId = searchParams.get("run_id") ?? lastRunId;

  function setSection(next: Section) {
    const sp = new URLSearchParams(searchParams);
    if (next === "history") sp.set("section", "history");
    else sp.delete("section");
    setSearchParams(sp, { replace: true });
  }

  function syncRunId(nextRunId: string | null) {
    const sp = new URLSearchParams(searchParams);
    if (nextRunId) sp.set("run_id", nextRunId);
    else sp.delete("run_id");
    setSearchParams(sp, { replace: true });
    setLastRunId(nextRunId ?? "");
    try {
      if (nextRunId) localStorage.setItem("lastAutoSortRunId", nextRunId);
      else localStorage.removeItem("lastAutoSortRunId");
    } catch {
      // ignore storage issues
    }
  }

  async function loadPreview() {
    if (!token) return;
    setPreviewBusy(true);
    setPreviewError(null);
    try {
      const res = await previewAutoSort(token, { include_tagged: false });
      setPreview(res as PreviewResponse);
      setSelected({});
    } catch (e: any) {
      setPreviewError(e?.message ?? "Не удалось загрузить предпросмотр");
    } finally {
      setPreviewBusy(false);
    }
  }

  useEffect(() => {
    if (section === "preview") {
      void loadPreview();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section, token]);

  async function onApply(noteIds?: number[]) {
    if (!token || !preview?.plan_id || applyBusy) return;
    setApplyBusy(true);
    try {
      const res = await applyAutoSort(token, {
        plan_id: preview.plan_id,
        note_ids: noteIds && noteIds.length ? noteIds : undefined,
        apply_needs_review: false,
      });
      const applied = Number(res.applied_count ?? 0);
      setToastMsg(`Применено к ${applied} заметкам.`);
      setToastOpen(true);
      if (res.run_id) syncRunId(res.run_id);
      await loadPreview();
    } finally {
      setApplyBusy(false);
    }
  }

  async function onUndo() {
    if (!token || !runId || undoBusy) return;
    setUndoBusy(true);
    try {
      const res = await undoAutoSort(token, runId);
      if (runId === lastRunId) syncRunId(null);
      const undone = Number(res.undone_count ?? 0);
      setToastMsg(`Откат выполнен: ${undone}`);
      setToastOpen(true);
    } finally {
      setUndoBusy(false);
    }
  }

  const selectedIds = Object.keys(selected)
    .map((x) => parseInt(x, 10))
    .filter((n) => Number.isFinite(n));

  const grouped = useMemo(() => groupItems(preview?.items ?? []), [preview]);

  return (
    <AppShell title="Авторазбор" back backFallback="/">
      <div className="row">
        <button
          className={`btn ${section === "preview" ? "btnPrimary" : ""}`}
          onClick={() => setSection("preview")}
        >
          Предпросмотр
        </button>
        <button
          className={`btn ${section === "history" ? "btnPrimary" : ""}`}
          onClick={() => setSection("history")}
        >
          История
        </button>
      </div>

      {section === "preview" ? (
        <div className="card" style={{ padding: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
            <div>
              <div style={{ fontWeight: 800 }}>Предпросмотр</div>
              {preview?.summary ? (
                <div className="small" style={{ marginTop: 6 }}>
                  Готово: {preview.summary.ready}, нужна проверка: {preview.summary.needs_review}, без изменений: {preview.summary.no_changes}
                </div>
              ) : null}
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button className="btn" onClick={() => onApply(selectedIds)} disabled={!selectedIds.length || applyBusy}>
                Применить выбранное
              </button>
              <button className="btn btnPrimary" onClick={() => onApply()} disabled={applyBusy || !preview?.items?.length}>
                Применить все
              </button>
            </div>
          </div>

          {previewBusy ? <div className="small" style={{ marginTop: 10 }}>Загрузка...</div> : null}
          {previewError ? <div className="small" style={{ marginTop: 10, color: "#b00" }}>{previewError}</div> : null}
          {!previewBusy && !previewError && !preview?.items?.length ? (
            <div className="small" style={{ marginTop: 10 }}>Нечего применять.</div>
          ) : null}

          <div className="col" style={{ marginTop: 12 }}>
            {grouped.map((group) => (
              <div key={group.key} className="card" style={{ padding: 12 }}>
                <div style={{ fontWeight: 700 }}>{group.key}</div>
                <div className="col" style={{ marginTop: 8 }}>
                  {group.items.map((item) => {
                    const noteId = item.note_id ?? 0;
                    const checked = !!selected[noteId];
                    const tags = item.tags_to_add?.length ? item.tags_to_add.join(" ") : "—";
                    const url = item.detected_urls?.[0] ?? "";
                    const confidenceValue = typeof item.confidence === "number" ? item.confidence.toFixed(2) : null;
                    const conflictReason = item.conflict_reason;
                    const explanations = item.explanations ?? [];
                    const showDiagnostics = Boolean(confidenceValue || conflictReason || explanations.length);
                    return (
                      <label key={noteId} className="row" style={{ alignItems: "center" }}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const next = { ...selected };
                            if (e.target.checked) next[noteId] = true;
                            else delete next[noteId];
                            setSelected(next);
                          }}
                        />
                        <div>
                          <div>
                            <b>#{noteId}</b> {item.primary_domain ? `· ${item.primary_domain}` : ""}
                          </div>
                          <div className="small">Теги: {tags}</div>
                          {url ? <div className="small muted">{url}</div> : null}
                          {item.needs_review ? (
                            <div className="small" style={{ color: "#b85b00" }}>нужна проверка</div>
                          ) : null}
                          {showDiagnostics ? (
                            <div className="small muted" style={{ marginTop: 4 }}>
                              {confidenceValue ? <div>confidence: {confidenceValue}</div> : null}
                              {conflictReason ? <div>reason: {conflictReason}</div> : null}
                              {explanations.length ? (
                                <div>explanations: {explanations.join("; ")}</div>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="card" style={{ padding: 14 }}>
          <div style={{ fontWeight: 800 }}>История</div>
          <div className="small" style={{ marginTop: 6 }}>
            {runId ? `Последний запуск: ${runId}` : "Последний запуск: —"}
          </div>
          <button className="btn btnPrimary" onClick={onUndo} disabled={!runId || undoBusy || !token} style={{ marginTop: 10 }}>
            Откатить последний запуск
          </button>
        </div>
      )}

      <ToastUndo
        open={toastOpen}
        message={toastMsg}
        onClose={() => setToastOpen(false)}
      />
    </AppShell>
  );
}
