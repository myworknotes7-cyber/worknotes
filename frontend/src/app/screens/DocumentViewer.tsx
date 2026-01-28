import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { Document, Page, pdfjs } from "react-pdf";
import ObsidianEditor from "../components/editor/ObsidianEditor";
import { Button, Card } from "../../ui/primitives";
import AppShell from "../components/AppShell";
import { API_BASE } from "../api/http";
import {
  getDocMeta,
  getDocContent,
  updateDocContent,
  type DocMeta,
  type DocContentResponse,
} from "../api/docs";

import "react-pdf/dist/esm/Page/AnnotationLayer.css";
import "react-pdf/dist/esm/Page/TextLayer.css";

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url
).toString();
// Avoid worker issues in test/dev environments.
pdfjs.disableWorker = true;

const SAVE_DEBOUNCE_MS = 900;

export default function DocumentViewer(props: { token: string }) {
  const params = useParams();
  const docId = Number(params.id);
  const [doc, setDoc] = useState<DocMeta | null>(null);
  const [docError, setDocError] = useState<string | null>(null);
  const [docLoading, setDocLoading] = useState(true);

  const [contentState, setContentState] = useState<DocContentResponse | null>(null);
  const [contentValue, setContentValue] = useState("");
  const [lastSaved, setLastSaved] = useState("");
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");

  const [pdfPages, setPdfPages] = useState(0);
  const [pdfPage, setPdfPage] = useState(1);
  const [pdfScale, setPdfScale] = useState(1);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const editorMode = useMemo(() => {
    const name = (doc?.title || "").toLowerCase();
    return doc?.mime === "text/markdown" || name.endsWith(".md") ? "md" : "txt";
  }, [doc?.mime, doc?.title]);

  const pdfUrl = useMemo(() => {
    if (!docId) return "";
    const base = API_BASE?.replace(/\/$/, "") || "";
    return `${base}/api/docs/${docId}/pdf`;
  }, [docId]);

  const pdfOptions = useMemo(() => {
    return {
      httpHeaders: props.token ? { Authorization: `Bearer ${props.token}` } : undefined,
      disableRange: true,
      disableStream: true,
    };
  }, [props.token]);

  useEffect(() => {
    if (!doc || doc.kind !== "pdf") {
      setPdfError(null);
      return;
    }
    setPdfError(null);
  }, [doc, pdfUrl]);

  useEffect(() => {
    if (!docId) {
      setDocError("Неверный идентификатор документа");
      setDocLoading(false);
      return;
    }
    setDocLoading(true);
    setDocError(null);
    setDoc(null);

    (async () => {
      try {
        const meta = await getDocMeta(docId);
        setDoc(meta);
      } catch (err: any) {
        setDocError(err?.message ?? "Не удалось загрузить документ");
      } finally {
        setDocLoading(false);
      }
    })();
  }, [docId]);

  useEffect(() => {
    if (!doc || doc.kind !== "text") {
      setContentState(null);
      setContentValue("");
      setLastSaved("");
      setSaveStatus("idle");
      return;
    }

    (async () => {
      try {
        const content = await getDocContent(doc.id);
        setContentState(content);
        setContentValue(content.content ?? "");
        setLastSaved(content.content ?? "");
        setSaveStatus(content.mode === "editable" ? "saved" : "idle");
      } catch (err: any) {
        setDocError(err?.message ?? "Не удалось загрузить содержимое");
      }
    })();
  }, [doc]);

  useEffect(() => {
    if (!contentState || contentState.mode !== "editable") return;
    if (contentValue === lastSaved) return;

    setSaveStatus("saving");
    const timer = setTimeout(async () => {
      try {
        const res = await updateDocContent(docId, {
          content: contentValue,
          version: contentState.version ?? undefined,
        });
        setContentState((prev) =>
          prev ? { ...prev, version: res.version, content: contentValue } : prev
        );
        setLastSaved(contentValue);
        setSaveStatus("saved");
      } catch {
        setSaveStatus("error");
      }
    }, SAVE_DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [contentValue, contentState, docId, lastSaved]);

  const canPrev = pdfPage > 1;
  const canNext = pdfPages > 0 && pdfPage < pdfPages;

  const statusLabel =
    saveStatus === "saving"
      ? "Saving..."
      : saveStatus === "error"
        ? "Error"
        : saveStatus === "saved"
          ? "Saved"
          : "";

  return (
    <AppShell
      title={doc?.title || "Документ"}
      back
      backFallback="/"
    >
      {docLoading ? (
        <Card className="p-4">
          <div className="small muted">Загрузка документа...</div>
        </Card>
      ) : docError ? (
        <Card className="p-4">
          <div className="small" style={{ color: "#b85b00" }}>
            {docError}
          </div>
        </Card>
      ) : doc?.kind === "pdf" ? (
        <div className="col" style={{ gap: 12 }}>
          <Card className="p-3">
            <div className="row" style={{ alignItems: "center", justifyContent: "space-between" }}>
              <div className="small muted">
                {pdfPages ? `Страница ${pdfPage} из ${pdfPages}` : "Загрузка PDF..."}
              </div>
              <div className="row" style={{ gap: 8 }}>
                <Button size="sm" variant="secondary" onClick={() => setPdfPage((p) => Math.max(1, p - 1))} disabled={!canPrev}>
                  ←
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setPdfPage((p) => p + 1)} disabled={!canNext}>
                  →
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setPdfScale((s) => Math.max(0.7, s - 0.1))}>
                  −
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setPdfScale((s) => Math.min(2.0, s + 0.1))}>
                  +
                </Button>
              </div>
            </div>
          </Card>

          <Card className="p-3" style={{ overflow: "auto" }}>
            {pdfError ? (
              <div className="small" style={{ color: "#b85b00" }}>
                {pdfError}
              </div>
            ) : (
              <Document
                file={pdfUrl}
                options={pdfOptions}
                loading={<div className="small muted">Загрузка...</div>}
                error={"Failed to load PDF file."}
                onLoadSuccess={(info) => {
                  setPdfPages(info.numPages || 0);
                  setPdfPage(1);
                }}
                onLoadError={(err) => {
                  setPdfError(`Не удалось загрузить PDF (${String(err)})`);
                }}
                onSourceError={(err) => {
                  setPdfError(`Не удалось загрузить PDF (${String(err)})`);
                }}
              >
                <Page pageNumber={pdfPage} scale={pdfScale} />
              </Document>
            )}
          </Card>
        </div>
      ) : doc?.kind === "text" ? (
        <div className="col" style={{ gap: 12 }}>
          {!contentState ? (
            <Card className="p-4">
              <div className="small muted">Загрузка содержимого...</div>
            </Card>
          ) : contentState.mode === "readonly" ? (
            <>
              <Card
                className="p-3"
                data-testid="readonly-banner"
                style={{ borderColor: "rgba(244,183,64,0.45)" }}
              >
                <div className="small" style={{ color: "#f4b740" }}>
                  Файл слишком большой для редактирования
                </div>
                {contentState.size_bytes ? (
                  <div className="small muted" style={{ marginTop: 6 }}>
                    Размер: {Math.round(contentState.size_bytes / 1024)} KB
                  </div>
                ) : null}
              </Card>
              <Card className="p-3">
                <div className="small muted">Содержимое доступно только для чтения.</div>
              </Card>
            </>
          ) : (
            <>
              <div className="row" style={{ alignItems: "center", justifyContent: "space-between" }}>
                <div className="small muted">Редактор</div>
                <div className="small" data-testid="save-status">
                  {statusLabel}
                </div>
              </div>
              <Card className="p-2">
                <ObsidianEditor
                  mode={editorMode}
                  value={contentValue}
                  onChange={(value) => setContentValue(value)}
                />
              </Card>
            </>
          )}
        </div>
      ) : (
        <Card className="p-4">
          <div className="small muted">Формат документа не поддерживается.</div>
        </Card>
      )}
    </AppShell>
  );
}
