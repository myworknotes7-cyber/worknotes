import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import AppShell from "../components/AppShell";
import ResolveModal, { ResolveChoice, ResolveRule } from "../components/ResolveModal";
import ToastUndo from "../components/ToastUndo";
import ConfirmSheet from "../components/ConfirmSheet";
import SideSheet from "../components/SideSheet";
import { previewAutoSort, resolveAutoSortApply, ignoreAutoSort, undoAutoSort } from "../api/inbox";
import { DomainRule, createDomainRule, listDomains, listDomainRules, updateDomainRule } from "../api/domains";
import { deleteNote, archiveNote, unarchiveNote, restoreNote, getNote, listNotes, NoteItem } from "../api/notes";
import { addTag, removeTag } from "../api/tags";
import { createFileKindRule } from "../api/fileKindRules";
import {
  acceptObservedPattern,
  dismissObservedPattern,
  getObservedPatternSuggestion,
  ObservedPatternSuggestion,
  ignoreObservedPattern,
} from "../api/observedPatterns";
import { Button, Card, Input } from "../../ui/primitives";
import { EmptyState, ErrorState, LoadingCard } from "../../ui/feedback";
import { getDisplayTitle } from "../../shared/lib/noteDisplay";

type PreviewItemRule = {
  rule_id?: number | null;
  name?: string | null;
  domain?: string | null;
  mode?: "auto" | "suggest" | "manual" | null;
};

type PreviewItem = {
  note_id?: number | null;
  detected_urls?: string[] | null;
  primary_domain?: string | null;
  candidates_domains?: string[] | null;
  candidate_rules?: ResolveRule[];
  selected_rule_id?: string | number | null;
  matched_rule?: PreviewItemRule | null;
  tags_to_add?: string[];
  confidence?: number;
  conflict_reason?: "MULTI_DOMAIN" | "MULTI_RULE" | "CONFLICT_TAGS" | null;
  explanations?: string[];
  needs_review?: boolean;
  reason?: string;
  ignored?: boolean;
};

type GroupKey = "no_rule" | "conflict" | "needs_review";

type ConfirmState = {
  open: boolean;
  noteIds: number[];
};

type TagState = {
  open: boolean;
  noteIds: number[];
};

type SortMode = "newest" | "oldest" | "source";

type BulkReport = {
  title: string;
  failed: Array<{ id: number; error: string }>;
};

const GROUPS: Array<{ key: GroupKey; label: string }> = [
  { key: "no_rule", label: "Без правила" },
  { key: "conflict", label: "Конфликт" },
  { key: "needs_review", label: "Нужна проверка" },
];

const RULE_SUGGESTION_KEY = "manualResolveRuleAutoCounts";
const RULE_SUGGESTION_THRESHOLD = 3;

const SYSTEM_TAGS = new Set(["#video", "#audio", "#photo", "#doc", "#linkfile"]);

const HELPER_NO_RULE =
  "Добавьте правило — и такие файлы будут разбираться автоматически";

const HARD_EXTENSIONS = new Set([
  ".pdf",
  ".mp3",
  ".png",
  ".mp4",
  ".docx",
  ".xlsx",
  ".pptx",
  ".zip",
]);

const IMAGE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp"]);
const AUDIO_EXTENSIONS = new Set([".mp3", ".wav", ".ogg", ".m4a", ".flac"]);
const VIDEO_EXTENSIONS = new Set([".mp4", ".mov", ".avi", ".mkv", ".webm"]);
const DOC_EXTENSIONS = new Set([".pdf", ".doc", ".docx", ".ppt", ".pptx", ".xls", ".xlsx"]);
const ARCHIVE_EXTENSIONS = new Set([".zip", ".rar", ".7z", ".tar", ".gz"]);

const HARD_DOMAINS = [
  "youtube.com",
  "youtu.be",
  "docs.google.com",
  "drive.google.com",
  "github.com",
  "figma.com",
  "notion.so",
  "medium.com",
  "substack.com",
  "arxiv.org",
  "habr.com",
];

const SORT_OPTIONS: Array<{ value: SortMode; label: string }> = [
  { value: "newest", label: "Сначала новые" },
  { value: "oldest", label: "Сначала старые" },
  { value: "source", label: "По источнику" },
];

const FOCUS_REMOVE_ANIM_MS = 180;
const FOCUS_PRESS_MS = 140;
const FOCUS_PULSE_MS = 600;
const FOCUS_SHAKE_MS = 320;

const PREVIEW_PAGE_SIZE = 60;
const PREVIEW_PAGE_STEP = 60;
const PREVIEW_MAX_LIMIT = 600;
const VIRTUAL_HEADER_HEIGHT = 34;
const VIRTUAL_GROUP_GAP = 12;
const VIRTUAL_OVERSCAN = 6;

function isSystemTag(tag: string): boolean {
  return SYSTEM_TAGS.has(tag.toLowerCase());
}

function classifyItem(item: PreviewItem): GroupKey | null {
  const noRule = item.matched_rule?.rule_id == null && item.selected_rule_id == null;
  if (noRule) return "no_rule";
  if (item.conflict_reason != null) return "conflict";
  if (item.needs_review === true) return "needs_review";
  return null;
}

function isManualCandidate(item: PreviewItem): boolean {
  return classifyItem(item) !== null;
}

function matchQuery(item: PreviewItem, query: string): boolean {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return true;
  const id = item.note_id != null ? String(item.note_id) : "";
  const domain = item.primary_domain ?? "";
  const urls = (item.detected_urls ?? []).join(" ");
  const tags = (item.tags_to_add ?? []).join(" ");
  const ruleName = item.matched_rule?.name ?? "";
  const extra = [item.reason ?? "", ...(item.explanations ?? [])].join(" ");
  const haystack = [id, domain, urls, tags, ruleName, extra].join(" ").toLowerCase();
  return haystack.includes(normalized);
}

function normalizeTagName(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  return trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
}

function loadRuleSuggestionCounts(): Record<string, number> {
  try {
    const raw = localStorage.getItem(RULE_SUGGESTION_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return typeof parsed === "object" && parsed ? parsed : {};
  } catch {
    return {};
  }
}

function saveRuleSuggestionCounts(counts: Record<string, number>) {
  try {
    localStorage.setItem(RULE_SUGGESTION_KEY, JSON.stringify(counts));
  } catch {
    // ignore storage issues
  }
}

function getNoteLabel(note: {
  id?: number;
  note_id?: number;
  file_name?: string | null;
  fileName?: string | null;
  mime?: string | null;
  text_preview?: string | null;
  textPreview?: string | null;
  title?: string | null;
} | null): string {
  if (!note) return "";
  const fileName = note.file_name || note.fileName || "";
  const mime = note.mime || "";
  if (fileName) return mime ? `${fileName} (${mime})` : fileName;
  return getDisplayTitle(note);
}

function getFileKindLabel(note: NoteItem | null): string {
  if (!note) return "";
  const fileName = note.file_name || "";
  if (fileName.includes(".")) {
    const ext = "." + fileName.split(".").pop();
    return ext.toLowerCase();
  }
  if (note.mime && note.mime.includes("/")) {
    return `${note.mime.split("/")[0]}/*`;
  }
  return "";
}

function normalizeTagLabel(tag: string): string {
  const trimmed = (tag || "").trim();
  if (!trimmed) return "";
  return trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
}

function extractExtension(value: string | null | undefined): string {
  const raw = (value ?? "").trim().toLowerCase();
  if (!raw) return "";
  const clean = raw.split("?")[0].split("#")[0];
  const idx = clean.lastIndexOf(".");
  if (idx <= 0 || idx === clean.length - 1) return "";
  const ext = clean.slice(idx);
  return ext.length <= 16 ? ext : "";
}

function extractDomain(value: string | null | undefined): string {
  const raw = (value ?? "").trim();
  if (!raw) return "";
  if (!raw.includes("://") && !raw.includes("/")) return raw.toLowerCase();
  try {
    const normalized = raw.includes("://") ? raw : `https://${raw}`;
    return new URL(normalized).hostname.toLowerCase();
  } catch {
    return "";
  }
}

function formatShortDate(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getSourceLabel(item: PreviewItem | null, note: NoteItem | null): string {
  const primary = (item?.primary_domain ?? "").trim();
  if (primary) return primary;
  const url = note?.url || item?.detected_urls?.[0] || "";
  const domain = extractDomain(url);
  if (domain) return domain;
  return "telegram";
}

function getSuggestionTag(item: PreviewItem, note: NoteItem | null): string {
  const tagFromItem = (item.tags_to_add ?? []).find(Boolean) ?? "";
  const tagFromNote = note?.suggested_tag ?? "";
  const tagFromRule = item.matched_rule?.name ?? "";
  const resolved = normalizeTagLabel(tagFromItem || tagFromNote || tagFromRule);
  if (resolved) return resolved;
  const ext = extractExtension(note?.file_name) || extractExtension(note?.url) || extractExtension(item.detected_urls?.[0]);
  if (ext) {
    if (IMAGE_EXTENSIONS.has(ext)) return "#photo";
    if (AUDIO_EXTENSIONS.has(ext)) return "#audio";
    if (VIDEO_EXTENSIONS.has(ext)) return "#video";
    if (DOC_EXTENSIONS.has(ext)) return "#doc";
    if (ARCHIVE_EXTENSIONS.has(ext)) return "#linkfile";
  }
  const type = note?.type ?? "";
  if (type === "photo") return "#photo";
  if (type === "audio" || type === "voice") return "#audio";
  if (type === "video") return "#video";
  if (type === "document") return "#doc";
  if (type === "link") return "#linkfile";
  return "";
}

function hasHardSignal(item: PreviewItem, note: NoteItem | null): boolean {
  const fileName = note?.file_name ?? "";
  const url = note?.url || item.detected_urls?.[0] || "";
  const ext = extractExtension(fileName) || extractExtension(url);
  if (ext && HARD_EXTENSIONS.has(ext)) return true;
  const mime = (note?.mime ?? "").toLowerCase();
  if (mime.startsWith("image/") || mime.startsWith("audio/") || mime.startsWith("video/") || mime === "application/pdf") {
    return true;
  }
  const type = note?.type ?? "";
  if (["photo", "voice", "audio", "video", "document"].includes(type)) return true;
  const domain = extractDomain(item.primary_domain || url);
  if (domain && HARD_DOMAINS.some((hard) => domain === hard || domain.endsWith(`.${hard}`))) return true;
  if (item.matched_rule?.rule_id != null) return true;
  return false;
}

function getNoteVisual(item: PreviewItem, note: NoteItem | null) {
  const url = note?.url || item.detected_urls?.[0] || "";
  const fileName = note?.file_name ?? "";
  const ext = extractExtension(fileName) || extractExtension(url);
  const mime = (note?.mime ?? "").toLowerCase();
  const type = note?.type ?? "";
  const hasImage =
    type === "photo" || mime.startsWith("image/") || (ext && IMAGE_EXTENSIONS.has(ext));
  if (hasImage) {
    return { kind: "image", icon: "🖼️", thumbUrl: url && IMAGE_EXTENSIONS.has(ext) ? url : "" };
  }
  if (type === "audio" || type === "voice" || mime.startsWith("audio/") || (ext && AUDIO_EXTENSIONS.has(ext))) {
    return { kind: "audio", icon: "🎵" };
  }
  if (type === "video" || mime.startsWith("video/") || (ext && VIDEO_EXTENSIONS.has(ext))) {
    return { kind: "video", icon: "🎞️" };
  }
  if (ext && ARCHIVE_EXTENSIONS.has(ext)) {
    return { kind: "archive", icon: "🗜️" };
  }
  if (ext && DOC_EXTENSIONS.has(ext)) {
    return { kind: "doc", icon: "📄" };
  }
  if (type === "link" || url) {
    return { kind: "link", icon: "🔗" };
  }
  if (type === "text") {
    return { kind: "text", icon: "📝" };
  }
  return { kind: "unknown", icon: "❔" };
}

function formatFocusItemTitle(rawTitle: string): string {
  let next = (rawTitle || "").trim();
  if (!next) return "";
  next = next.replace(/^\s*\[[^\]]*seed[^\]]*\]\s*/i, "");
  next = next.replace(/^\s*seed\b[\s:.-]*/i, "");
  const colonIndex = next.lastIndexOf(":");
  if (colonIndex !== -1) {
    const after = next.slice(colonIndex + 1).trim();
    if (after) return after;
  }
  return next.trim();
}

function getSeedInfo(rawTitle: string): { type: string; icon: string } | null {
  const raw = (rawTitle || "").toLowerCase();
  if (!raw) return null;
  const hasSeed = raw.includes("[seed]") || /\bseed\b/.test(raw);
  if (!hasSeed) return null;
  if (raw.includes("image drop")) return { type: "image_drop", icon: "🖼️" };
  if (raw.includes("backup archive")) return { type: "backup_archive", icon: "📦" };
  if (raw.includes("voice memo")) return { type: "voice_memo", icon: "🎤" };
  if (raw.includes("invoice")) return { type: "document", icon: "📄" };
  return { type: "unknown", icon: "❓" };
}

function FileVisual(props: {
  visual: { kind: string; icon: string; thumbUrl?: string };
  size: number;
  showThumb?: boolean;
  iconTestId?: string;
  thumbTestId?: string;
}) {
  const { visual, size, showThumb, iconTestId = "file-icon", thumbTestId = "file-thumb" } = props;
  const style = { width: size, height: size };
  if (showThumb && visual.kind === "image" && visual.thumbUrl) {
    return (
      <div className="fileThumb" data-testid={thumbTestId} style={style}>
        <img src={visual.thumbUrl} alt="" />
      </div>
    );
  }
  return (
    <div className="fileIcon" data-testid={iconTestId} style={style}>
      {visual.icon}
    </div>
  );
}

export default function ProcessInbox(props: { token: string }) {
  const nav = useNavigate();
  const [previewItems, setPreviewItems] = useState<PreviewItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadMoreBusy, setLoadMoreBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showIgnored, setShowIgnored] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>("newest");
  const [draftShowIgnored, setDraftShowIgnored] = useState(false);
  const [draftSortMode, setDraftSortMode] = useState<SortMode>("newest");
  const [search, setSearch] = useState("");
  const [previewLimit, setPreviewLimit] = useState(PREVIEW_PAGE_SIZE);
  const [selected, setSelected] = useState<Record<number, true>>({});
  const [activeId, setActiveId] = useState<number | null>(null);
  const [selectionBarHidden, setSelectionBarHidden] = useState(false);
  const [localTags, setLocalTags] = useState<Record<number, string[]>>({});
  const [actionBusy, setActionBusy] = useState(false);
  const [ignoreBusyId, setIgnoreBusyId] = useState<number | null>(null);

  const [resolveOpen, setResolveOpen] = useState(false);
  const [resolveItem, setResolveItem] = useState<PreviewItem | null>(null);
  const [resolveMode, setResolveMode] = useState<"single" | "bulk">("single");
  const [resolveTargetIds, setResolveTargetIds] = useState<number[]>([]);
  const [resolveChoice, setResolveChoice] = useState<ResolveChoice>({
    domain: "",
    ruleId: "",
    applySystemTags: true,
  });
  const [resolveError, setResolveError] = useState<string | null>(null);
  const [resolveLoading, setResolveLoading] = useState(false);
  const [resolveReport, setResolveReport] = useState<{ failed: Array<{ id: number; error: string }> } | null>(null);
  const [domains, setDomains] = useState<string[]>([]);
  const [domainsStatus, setDomainsStatus] = useState<"idle" | "loading" | "error" | "ready">("idle");
  const [domainsError, setDomainsError] = useState<string | null>(null);
  const [domainRules, setDomainRules] = useState<DomainRule[]>([]);
  const [ruleSuggestion, setRuleSuggestion] = useState<{ ruleId: string; domain?: string } | null>(null);
  const [ruleSuggestionBusy, setRuleSuggestionBusy] = useState(false);
  const [createRuleOpen, setCreateRuleOpen] = useState(false);
  const [createRuleMode, setCreateRuleMode] = useState<"domain" | "type" | "extension">("domain");
  const [createRuleDomain, setCreateRuleDomain] = useState("");
  const [createRuleTarget, setCreateRuleTarget] = useState("");
  const [createRuleTag, setCreateRuleTag] = useState("");
  const [createRuleFileKind, setCreateRuleFileKind] = useState("");
  const [createRuleBusy, setCreateRuleBusy] = useState(false);
  const [createRuleError, setCreateRuleError] = useState<string | null>(null);
  const [createRuleSourceId, setCreateRuleSourceId] = useState<number | null>(null);

  const [focusIds, setFocusIds] = useState<number[]>([]);
  const [focusIndex, setFocusIndex] = useState(0);
  const [focusView, setFocusView] = useState<"player" | "list">("player");
  const [focusNote, setFocusNote] = useState<NoteItem | null>(null);
  const [focusBusy, setFocusBusy] = useState(false);
  const [focusPendingAction, setFocusPendingAction] = useState<{ type: string; ids: number[] } | null>(null);
  const [focusPressedAction, setFocusPressedAction] = useState<string | null>(null);
  const [focusPulseIds, setFocusPulseIds] = useState<Record<number, true>>({});
  const [focusShakeIds, setFocusShakeIds] = useState<Record<number, true>>({});
  const [inboxItems, setInboxItems] = useState<NoteItem[]>([]);
  const [resumeFocus, setResumeFocus] = useState<{ ids: number[]; index: number } | null>(null);
  const [focusReturnView, setFocusReturnView] = useState<"list" | null>(null);

  const [confirmDelete, setConfirmDelete] = useState<ConfirmState>({ open: false, noteIds: [] });
  const [confirmArchive, setConfirmArchive] = useState<ConfirmState>({ open: false, noteIds: [] });
  const [tagModal, setTagModal] = useState<TagState>({ open: false, noteIds: [] });
  const [tagValue, setTagValue] = useState("");

  const [undoAction, setUndoAction] = useState<null | (() => Promise<void>)>(null);
  const [undoBusy, setUndoBusy] = useState(false);
  const [toastOpen, setToastOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState("");
  const [bulkReport, setBulkReport] = useState<BulkReport | null>(null);
  const [removingIds, setRemovingIds] = useState<Record<number, true>>({});

  const listRef = useRef<HTMLDivElement | null>(null);
  const [viewportHeight, setViewportHeight] = useState<number>(() => (typeof window !== "undefined" ? window.innerHeight : 800));
  const [scrollTop, setScrollTop] = useState<number>(() => (typeof window !== "undefined" ? window.scrollY : 0));
  const [listOffsetTop, setListOffsetTop] = useState(0);

  const [observedSuggestion, setObservedSuggestion] = useState<ObservedPatternSuggestion | null>(null);
  const [observedBusy, setObservedBusy] = useState(false);

  useEffect(() => {
    setDraftShowIgnored(showIgnored);
  }, [showIgnored]);

  useEffect(() => {
    setDraftSortMode(sortMode);
  }, [sortMode]);

  function formatErrorMessage(err: any, fallback: string) {
    const detail = err?.detail || err?.message;
    if (detail === "NOTE_NOT_FOUND") return "Заметка не найдена";
    return detail || fallback;
  }

  function formatResolveError(err: any) {
    const detail = err?.detail || err?.message || "";
    if (detail === "note not found" || detail === "NOTE_NOT_FOUND") return "Заметка не найдена";
    if (detail === "plan has no items") return "Нет элементов для разбора";
    if (detail === "conflict_domain_not_allowed") return "Недопустимый домен";
    if (detail === "chosen_rule_id not in chosen_domain") return "Правило не относится к выбранному домену";
    if (!resolveChoice.domain) return "Выберите домен";
    return detail || "Не удалось применить разбор";
  }

  function showToast(message: string, undo?: (() => Promise<void>) | null) {
    setToastMsg(message);
    setToastOpen(true);
    setUndoAction(undo ? () => undo : null);
  }

  async function runUndo() {
    if (!undoAction || undoBusy) return;
    const action = undoAction;
    setUndoBusy(true);
    setUndoAction(null);
    try {
      await action();
    } catch (e: any) {
      showToast(formatErrorMessage(e, "Не удалось отменить действие"));
    } finally {
      setUndoBusy(false);
    }
  }

  async function runBulkOperation(
    ids: number[],
    op: (id: number) => Promise<void>,
    errorFallback: string
  ): Promise<{ succeeded: number[]; failed: Array<{ id: number; error: string }> }> {
    const queue = [...ids];
    const succeeded: number[] = [];
    const failed: Array<{ id: number; error: string }> = [];
    const concurrency = Math.min(4, queue.length);

    const runWorker = async () => {
      while (queue.length) {
        const id = queue.shift();
        if (!id) continue;
        try {
          await op(id);
          succeeded.push(id);
        } catch (e: any) {
          failed.push({ id, error: formatErrorMessage(e, errorFallback) });
        }
      }
    };

    await Promise.all(Array.from({ length: concurrency }, runWorker));
    return { succeeded, failed };
  }

  function applyProcessFilters() {
    setShowIgnored(draftShowIgnored);
    setSortMode(draftSortMode);
    setFiltersOpen(false);
  }

  function resetProcessFilters() {
    setDraftShowIgnored(false);
    setDraftSortMode("newest");
    setShowIgnored(false);
    setSortMode("newest");
    setFiltersOpen(false);
  }

  function closeFilters() {
    setFiltersOpen(false);
    setDraftShowIgnored(showIgnored);
    setDraftSortMode(sortMode);
  }

  function trackRuleSuggestion(ruleIdRaw: string | number | null | undefined, domain?: string | null) {
    const ruleId = ruleIdRaw != null ? String(ruleIdRaw).trim() : "";
    if (!ruleId || ruleSuggestion) return;
    const counts = loadRuleSuggestionCounts();
    const nextCount = (counts[ruleId] ?? 0) + 1;
    if (nextCount >= RULE_SUGGESTION_THRESHOLD) {
      counts[ruleId] = 0;
      saveRuleSuggestionCounts(counts);
      setRuleSuggestion({ ruleId, domain: domain ?? undefined });
      return;
    }
    counts[ruleId] = nextCount;
    saveRuleSuggestionCounts(counts);
  }

  async function loadPreview(limitOverride?: number) {
    if (!props.token) return;
    setLoading(true);
    setError(null);
    try {
      const limit = limitOverride ?? previewLimit;
      const [res, suggestion] = await Promise.all([
        previewAutoSort(props.token, { include_tagged: false, include_ignored: showIgnored, limit }),
        getObservedPatternSuggestion(props.token).catch(() => null),
      ]);
      const items = (res?.items ?? []) as PreviewItem[];
      setPreviewItems(items);
      setObservedSuggestion(suggestion);

      try {
        const inboxRes = await listNotes({ status: "inbox", page: 1, page_size: 200 }, props.token);
        setInboxItems(inboxRes.items ?? []);
      } catch {
        setInboxItems([]);
      }

      const allowed = new Set(
        items.filter(isManualCandidate).map((item) => item.note_id).filter((id): id is number => Boolean(id))
      );
      setSelected((prev) => {
        const next: Record<number, true> = {};
        for (const key of Object.keys(prev)) {
          const id = Number(key);
          if (allowed.has(id)) next[id] = true;
        }
        if (Object.keys(next).length) {
          setSelectionBarHidden(false);
        }
        return next;
      });
      setLocalTags((prev) => {
        const next: Record<number, string[]> = {};
        for (const key of Object.keys(prev)) {
          const id = Number(key);
          if (allowed.has(id)) next[id] = prev[id];
        }
        return next;
      });
      setActiveId((prev) => (prev && allowed.has(prev) ? prev : null));
    } catch (e: any) {
      setError(e?.message ?? "Не удалось загрузить ручную очередь");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setPreviewLimit(PREVIEW_PAGE_SIZE);
    void loadPreview(PREVIEW_PAGE_SIZE);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.token, showIgnored]);

  function rulesForDomain(domain: string): ResolveRule[] {
    if (!domain) return [];
    return domainRules
      .filter((rule) => (rule.domain ?? "").trim() === domain)
      .map((rule) => ({
        rule_id: rule.id,
        title: rule.tag_name,
        match_domain: rule.domain,
        tags: [rule.tag_name],
      }));
  }

  function resolveChoiceForDomain(domainValue: string | null | undefined): ResolveChoice {
    const base = { domain: "", ruleId: "", applySystemTags: true };
    const domain = (domainValue ?? "").trim();
    if (!domain || domainsStatus !== "ready") return base;
    if (!domains.includes(domain)) return base;
    const rules = rulesForDomain(domain);
    const ruleId = rules.length === 1 && rules[0].rule_id != null ? String(rules[0].rule_id) : "";
    return { domain, ruleId, applySystemTags: true };
  }

  function defaultResolveChoice(item: PreviewItem): ResolveChoice {
    return resolveChoiceForDomain(item.primary_domain);
  }

  function defaultResolveChoiceForItems(items: PreviewItem[]): ResolveChoice {
    if (!items.length) return { domain: "", ruleId: "", applySystemTags: true };
    const domainsFromItems = items.map((item) => (item.primary_domain ?? "").trim());
    if (domainsFromItems.some((value) => !value)) return { domain: "", ruleId: "", applySystemTags: true };
    const unique = new Set(domainsFromItems);
    if (unique.size !== 1) return { domain: "", ruleId: "", applySystemTags: true };
    return resolveChoiceForDomain(domainsFromItems[0]);
  }

  function noteMeta(note: NoteItem | null): string {
    if (!note) return "";
    const parts: string[] = [];
    if (note.type) parts.push(note.type);
    if (note.file_name) {
      const file = note.mime ? `${note.file_name} (${note.mime})` : note.file_name;
      if (!parts.includes(file)) parts.push(file);
    }
    return parts.join(" · ");
  }

  function defaultFileKind(note: NoteItem | null, item: PreviewItem | null): string {
    const url = note?.url || item?.detected_urls?.[0] || "";
    const fileName = note?.file_name || "";
    const ext = extractExtension(fileName) || extractExtension(url);
    if (ext) return ext;
    const mime = note?.mime || "";
    if (mime && mime.includes("/")) {
      return `${mime.split("/", 1)[0]}/*`;
    }
    const type = note?.type || "";
    if (type === "photo") return "image/*";
    if (type === "audio" || type === "voice") return "audio/*";
    if (type === "video") return "video/*";
    if (type === "document") return "application/*";
    return "";
  }

  function openCreateRule() {
    const note = focusNote || noteById.get(focusId) || null;
    const domain = (focusItem?.primary_domain ?? extractDomain(note?.url ?? "")).trim();
    const fileKind = defaultFileKind(note, focusItem);
    const suggestedTag = normalizeTagName(focusItem?.matched_rule?.name ?? note?.suggested_tag ?? "");

    setCreateRuleMode(domain ? "domain" : fileKind ? "type" : "extension");
    setCreateRuleDomain(domain);
    setCreateRuleTarget(domain || domains[0] || "unsorted");
    setCreateRuleTag(suggestedTag);
    setCreateRuleFileKind(fileKind);
    setCreateRuleError(null);
    setCreateRuleSourceId(focusId || null);
    setCreateRuleOpen(true);
  }

  function closeCreateRule() {
    setCreateRuleOpen(false);
    setCreateRuleBusy(false);
    setCreateRuleError(null);
    setCreateRuleSourceId(null);
  }

  async function applyCreateRule() {
    if (!props.token || createRuleBusy) return;
    const sourceId = createRuleSourceId ?? focusId;
    if (sourceId) {
      setPendingFocusAction("create-rule", [sourceId]);
    }
    setCreateRuleBusy(true);
    setCreateRuleError(null);
    try {
      if (createRuleMode === "domain") {
        const domain = createRuleDomain.trim();
        const tag = normalizeTagName(createRuleTag);
        if (!domain) {
          setCreateRuleError("Введите домен.");
          return;
        }
        if (!tag) {
          setCreateRuleError("Введите тег.");
          return;
        }
        await createDomainRule(props.token, {
          domain,
          mode: "manual",
          tag_name: tag,
          include_subdomains: true,
          is_pinned: true,
        });
      } else {
        let kind = createRuleFileKind.trim();
        if (!kind) {
          setCreateRuleError("Введите тип или расширение.");
          return;
        }
        if (!kind.includes("/") && !kind.startsWith(".")) {
          kind = `.${kind}`;
        }
        const target = createRuleTarget.trim();
        if (!target) {
          setCreateRuleError("Выберите целевую папку.");
          return;
        }
        await createFileKindRule(props.token, {
          file_kind: kind,
          action: "move_to_domain",
          target_id: target,
        });
      }
      showToast("Правило создано.");
      closeCreateRule();
      void loadDomains();
    } catch (e: any) {
      setCreateRuleError(formatErrorMessage(e, "Не удалось создать правило."));
    } finally {
      setCreateRuleBusy(false);
      clearPendingFocusAction();
    }
  }

  function openResolve(item: PreviewItem) {
    const noteId = item.note_id ?? 0;
    setResolveMode("single");
    setResolveItem(item);
    setResolveTargetIds(noteId ? [noteId] : []);
    setResolveChoice(defaultResolveChoice(item));
    setResolveError(null);
    setResolveLoading(false);
    setResolveReport(null);
    setResolveOpen(true);
  }

  async function loadDomains() {
    if (!props.token || domainsStatus === "loading") return;
    setDomainsStatus("loading");
    setDomainsError(null);
    try {
      const list = await listDomains(props.token);
      setDomains(list);
      try {
        const rules = await listDomainRules(props.token);
        setDomainRules(rules);
      } catch {
        setDomainRules([]);
      }
      setDomainsStatus("ready");
    } catch (e: any) {
      setDomains([]);
      setDomainRules([]);
      setDomainsStatus("error");
      setDomainsError("Не удалось загрузить домены. Повторить?");
    }
  }

  function openResolveBulk(ids: number[]) {
    if (ids.length === 1) {
      const item = previewItems.find((entry) => entry.note_id === ids[0]);
      if (item) {
        openResolve(item);
        return;
      }
    }
    const items = ids
      .map((id) => previewItems.find((entry) => entry.note_id === id))
      .filter((entry): entry is PreviewItem => Boolean(entry));
    setResolveMode("bulk");
    setResolveItem(null);
    setResolveTargetIds(ids);
    setResolveChoice(defaultResolveChoiceForItems(items));
    setResolveError(null);
    setResolveLoading(false);
    setResolveReport(null);
    setResolveOpen(true);
  }

  function closeResolve() {
    setResolveOpen(false);
    setResolveItem(null);
    setResolveMode("single");
    setResolveTargetIds([]);
    setResolveError(null);
    setResolveLoading(false);
    setResumeFocus(null);
  }

  function resolveTargetsSnapshot(): PreviewItem[] {
    if (resolveMode === "single") return resolveItem ? [resolveItem] : [];
    return resolveTargetIds
      .map((id) => previewItems.find((entry) => entry.note_id === id))
      .filter((entry): entry is PreviewItem => Boolean(entry));
  }

  function updateResolveChoice(patch: Partial<ResolveChoice>) {
    setResolveChoice((prev) => {
      const next = { ...prev, ...patch };
      if (patch.domain !== undefined) {
        const available = rulesForDomain(patch.domain);
        const hasRule = available.some((rule) => String(rule.rule_id ?? "") === next.ruleId);
        if (!hasRule) next.ruleId = "";
      }
      return next;
    });
  }

  const resolveTargets = useMemo(() => resolveTargetsSnapshot(), [resolveMode, resolveItem, resolveTargetIds, previewItems]);
  const resolveRules = rulesForDomain(resolveChoice.domain);
  const resolveNoteId = resolveItem?.note_id ?? null;

  useEffect(() => {
    if (!resolveOpen || domainsStatus !== "ready") return;
    if (resolveChoice.domain) return;
    if (resolveMode === "single" && resolveItem) {
      setResolveChoice(defaultResolveChoice(resolveItem));
      return;
    }
    if (resolveMode === "bulk") {
      setResolveChoice(defaultResolveChoiceForItems(resolveTargets));
    }
  }, [resolveOpen, domainsStatus, resolveChoice.domain, resolveMode, resolveItem, resolveTargets]);

  async function onResolveApply() {
    if (!props.token || resolveLoading) return;
    if (resolveDisabledReason) return;

    if (resolveMode === "bulk") {
      const ids = resolveTargetIds.filter(Boolean);
      if (!ids.length) return;
      setResolveLoading(true);
      setResolveError(null);
      try {
        const failed: Array<{ id: number; error: string }> = [];
        const resolved: number[] = [];
        const runIds: string[] = [];
        const queue = [...ids];
        const concurrency = Math.min(4, queue.length);
        const runWorker = async () => {
          while (queue.length) {
            const id = queue.shift();
            if (!id) continue;
            try {
              const res = await resolveAutoSortApply(props.token, {
                note_id: id,
                chosen_domain: resolveChoice.domain,
                chosen_rule_id: null,
                apply_system_tags: resolveChoice.applySystemTags,
              });
              if (res.run_id) runIds.push(res.run_id);
              trackRuleSuggestion(resolveChoice.ruleId, resolveChoice.domain);
              resolved.push(id);
            } catch (e: any) {
              failed.push({ id, error: formatResolveError(e) });
            }
          }
        };
        await Promise.all(Array.from({ length: concurrency }, runWorker));
        setResolveReport(failed.length ? { failed } : null);
        const message = failed.length
          ? `Разрулено: ${resolved.length}, ошибки: ${failed.length}`
          : `Разрулено: ${resolved.length}`;
        showToast(
          message,
          runIds.length
            ? async () => {
                for (const runId of runIds) {
                  await undoAutoSort(props.token, runId);
                }
                await loadPreview();
                showToast("Откат выполнен.");
              }
            : null
        );
        closeResolve();
        await loadPreview();
        clearSelection();
      } finally {
        setResolveLoading(false);
      }
      return;
    }

    if (!resolveItem) return;
    const noteId = resolveItem.note_id ?? 0;
    if (!noteId) return;

    setResolveLoading(true);
    setResolveError(null);
    try {
      const resume = resumeFocus;
      const res = await resolveAutoSortApply(props.token, {
        note_id: noteId,
        chosen_domain: resolveChoice.domain,
        chosen_rule_id: resolveChoice.ruleId ? resolveChoice.ruleId : null,
        apply_system_tags: resolveChoice.applySystemTags,
      });
      trackRuleSuggestion(resolveChoice.ruleId, resolveChoice.domain);
      const addedCount = res.added_tags?.length ?? 0;
      const runId = res.run_id ?? null;
      showToast(
        `Применено: ${addedCount}`,
        runId
          ? async () => {
              await undoAutoSort(props.token, runId);
              await loadPreview();
              showToast("Откат выполнен.");
            }
          : null
      );
      closeResolve();
      await loadPreview();
      if (resume && resume.ids.includes(noteId)) {
        const nextIds = resume.ids.filter((id) => id !== noteId);
        if (nextIds.length) {
          const nextIndex = Math.min(resume.index, nextIds.length - 1);
          setFocusIds(nextIds);
          setFocusIndex(nextIndex);
          setFocusView(nextIds.length > 5 ? "list" : "player");
        }
        setResumeFocus(null);
      }
      clearSelection();
    } catch (e: any) {
      const msg = formatResolveError(e);
      setResolveError(msg);
      showToast(msg);
    } finally {
      setResolveLoading(false);
    }
  }

  async function onIgnore(item: PreviewItem, ignored: boolean): Promise<boolean> {
    if (!props.token || ignoreBusyId) return false;
    const noteId = item.note_id ?? 0;
    if (!noteId) return false;

    setIgnoreBusyId(noteId);
    try {
      await ignoreAutoSort(props.token, { note_id: noteId, ignored });
      setPreviewItems((prev) => {
        if (!showIgnored && ignored) {
          return prev.filter((entry) => entry.note_id !== noteId);
        }
        return prev.map((entry) => (entry.note_id === noteId ? { ...entry, ignored } : entry));
      });
      await loadPreview();
      const message = ignored ? "????? ????????" : "????? ????";
      showToast(message, async () => {
        await ignoreAutoSort(props.token, { note_id: noteId, ignored: !ignored });
        await loadPreview();
        showToast("????? ????????.");
      });
      return true;
    } catch (e: any) {
      showToast(formatErrorMessage(e, "?? ??????? ????????? ?????"));
      return false;
    } finally {
      setIgnoreBusyId(null);
    }
  }


  const manualItems = useMemo(
    () => previewItems.filter(isManualCandidate).filter((item) => showIgnored || !item.ignored),
    [previewItems, showIgnored]
  );
  const filteredItems = useMemo(() => manualItems.filter((item) => matchQuery(item, search)), [manualItems, search]);

  const grouped = useMemo(() => {
    const buckets: Record<GroupKey, PreviewItem[]> = {
      no_rule: [],
      conflict: [],
      needs_review: [],
    };
    for (const item of filteredItems) {
      const key = classifyItem(item);
      if (key) buckets[key].push(item);
    }
    return GROUPS.map((group) => ({
      key: group.key,
      label: group.label,
      items: buckets[group.key],
    })).filter((group) => group.items.length);
  }, [filteredItems]);

  const selectedIds = Object.keys(selected)
    .map((x) => parseInt(x, 10))
    .filter((n) => Number.isFinite(n));
  const hasSelection = selectedIds.length > 0;
  const focusOpen = focusIds.length > 0;
  const mode: "queue" | "selection" | "focus" = focusOpen ? "focus" : hasSelection ? "selection" : "queue";
  const allVisibleSelected = filteredItems.length > 0 && selectedIds.length === filteredItems.length;
  const focusEnabled = selectedIds.length >= 1;
  const focusLayout = selectedIds.length <= 5 ? "player" : "list";
  const rowHeight = mode === "queue" ? 150 : 56;

  const viewportStart = Math.max(0, scrollTop - listOffsetTop);
  const viewportEnd = viewportStart + (viewportHeight || 800);

  const virtualGroups = useMemo(() => {
    let offset = 0;
    return grouped.map((group, index) => {
      const totalItems = group.items.length;
      const itemsStart = offset + VIRTUAL_HEADER_HEIGHT;
      const viewStart = viewportStart - itemsStart;
      const viewEnd = viewportEnd - itemsStart;
      const startIndex = Math.max(0, Math.floor(viewStart / rowHeight) - VIRTUAL_OVERSCAN);
      const endIndex = Math.min(totalItems, Math.ceil(viewEnd / rowHeight) + VIRTUAL_OVERSCAN);
      const topSpacer = Math.max(0, startIndex * rowHeight);
      const bottomSpacer = Math.max(0, (totalItems - endIndex) * rowHeight);
      const groupHeight =
        VIRTUAL_HEADER_HEIGHT +
        totalItems * rowHeight +
        (index < grouped.length - 1 ? VIRTUAL_GROUP_GAP : 0);
      const slice = {
        ...group,
        visibleItems: group.items.slice(startIndex, endIndex),
        topSpacer,
        bottomSpacer,
        totalItems,
      };
      offset += groupHeight;
      return slice;
    });
  }, [grouped, rowHeight, viewportEnd, viewportStart]);


  useEffect(() => {
    if (!selectedIds.length) setSelectionBarHidden(false);
  }, [selectedIds.length]);

  const focusId = focusIds[focusIndex] ?? 0;
  const focusItem = useMemo(() => {
    if (!focusId) return null;
    return previewItems.find((item) => item.note_id === focusId) ?? null;
  }, [previewItems, focusId]);
  const focusCount = focusIds.length;
  const focusSingle = focusCount === 1;
  const focusMulti = focusCount > 1;
  const focusActionBusy = actionBusy || !!focusPendingAction;
  const focusPendingIds = focusPendingAction?.ids ?? [];
  const focusPendingType = focusPendingAction?.type ?? "";
  const noteById = useMemo(() => {
    const map = new Map<number, NoteItem>();
    for (const item of inboxItems) {
      map.set(item.id, item);
    }
    return map;
  }, [inboxItems]);

  useEffect(() => {
    if (!resolveOpen) return;
    void loadDomains();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolveOpen, props.token]);

  useEffect(() => {
    if (!createRuleOpen) return;
    void loadDomains();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [createRuleOpen, props.token]);

  useEffect(() => {
    const updateMetrics = () => {
      setViewportHeight(window.innerHeight || 800);
      setScrollTop(window.scrollY || 0);
      if (listRef.current) {
        const rect = listRef.current.getBoundingClientRect();
        setListOffsetTop(rect.top + window.scrollY);
      }
    };
    updateMetrics();
    window.addEventListener("scroll", updateMetrics, { passive: true });
    window.addEventListener("resize", updateMetrics);
    return () => {
      window.removeEventListener("scroll", updateMetrics);
      window.removeEventListener("resize", updateMetrics);
    };
  }, []);

  useEffect(() => {
    if (!listRef.current) return;
    const rect = listRef.current.getBoundingClientRect();
    setListOffsetTop(rect.top + (window.scrollY || 0));
  }, [grouped.length, previewItems.length, search]);

  useEffect(() => {
    if (domainsStatus !== "ready") return;
    if (!resolveChoice.domain) return;
    if (!domains.includes(resolveChoice.domain)) {
      setResolveChoice((prev) => ({ ...prev, domain: "", ruleId: "" }));
    }
  }, [domains, domainsStatus, resolveChoice.domain]);

  useEffect(() => {
    if (!createRuleOpen) return;
    if (!createRuleTarget && domains.length) {
      setCreateRuleTarget(domains[0]);
    }
  }, [createRuleOpen, createRuleTarget, domains]);

  useEffect(() => {
    if (!focusOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      const key = event.key;
      if (key === "Escape") {
        event.preventDefault();
        closeFocus();
        return;
      }
      if (focusActionBusy) return;
      if (key === "Enter") {
        event.preventDefault();
        if (focusView === "player") {
          triggerFocusPress("resolve");
          focusResolve();
        } else {
          triggerFocusPress("bulk-resolve");
          focusResolveBulk();
        }
        return;
      }
      if (key === "ArrowLeft" && focusView === "player") {
        event.preventDefault();
        setFocusIndex((prev) => Math.max(0, prev - 1));
        return;
      }
      if (key === "ArrowRight" && focusView === "player") {
        event.preventDefault();
        setFocusIndex((prev) => Math.min(focusCount - 1, prev + 1));
        return;
      }
      if (key.toLowerCase() === "a") {
        event.preventDefault();
        if (focusView === "player") {
          triggerFocusPress("archive");
          focusArchive();
        } else {
          triggerFocusPress("bulk-archive");
          applyFocusBulkArchive();
        }
        return;
      }
      if (key.toLowerCase() === "t") {
        event.preventDefault();
        if (focusView === "player") {
          triggerFocusPress("tag");
          focusTag();
        } else if (focusIds.length) {
          triggerFocusPress("bulk-tag");
          setTagModal({ open: true, noteIds: focusIds });
        }
        return;
      }
      if (key.toLowerCase() === "i") {
        event.preventDefault();
        if (focusView === "player") {
          triggerFocusPress("ignore");
          void focusIgnore();
        } else {
          triggerFocusPress("bulk-ignore");
          void applyFocusBulkIgnore();
        }
        return;
      }
      if (key.toLowerCase() === "d") {
        event.preventDefault();
        if (focusView === "player") {
          triggerFocusPress("delete");
          focusDelete();
        } else if (focusIds.length) {
          triggerFocusPress("bulk-delete");
          setConfirmDelete({ open: true, noteIds: focusIds });
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    applyFocusBulkArchive,
    applyFocusBulkIgnore,
    closeFocus,
    focusActionBusy,
    focusArchive,
    focusCount,
    focusDelete,
    focusIgnore,
    focusOpen,
    focusResolve,
    focusResolveBulk,
    focusTag,
    focusView,
    focusIds,
  ]);

  useEffect(() => {
    if (!hasSelection || focusOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if (event.key === "Escape") {
        event.preventDefault();
        clearSelection();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [clearSelection, focusOpen, hasSelection]);
  const resolveNote = resolveNoteId ? noteById.get(resolveNoteId) ?? null : null;
  const resolvePreviewTitle = resolveNoteId
    ? getNoteLabel({ ...resolveItem, ...resolveNote, id: resolveNoteId })
    : "";
  const resolvePreviewSubtitle = noteMeta(resolveNote);
  async function applyRuleSuggestion() {
    if (!props.token || !ruleSuggestion || ruleSuggestionBusy) return;
    setRuleSuggestionBusy(true);
    try {
      const rules = await listDomainRules(props.token);
      const rule = rules.find((item) => String(item.id) === ruleSuggestion.ruleId);
      if (!rule) {
        showToast("Правило не найдено.");
        return;
      }
      if (rule.mode === "auto") {
        showToast("Правило уже применяется автоматически.");
        return;
      }
      await updateDomainRule(props.token, rule.id, {
        domain: rule.domain,
        mode: "auto",
        tag_name: rule.tag_name,
        include_subdomains: rule.include_subdomains,
        is_pinned: rule.is_pinned,
      });
      showToast(`Правило для ${rule.domain} включено в авторазбор.`);
      await loadPreview();
    } catch (e: any) {
      showToast(formatErrorMessage(e, "Не удалось обновить правило"));
    } finally {
      setRuleSuggestion(null);
      setRuleSuggestionBusy(false);
    }
  }

  let resolveDisabledReason: string | null = null;
  if (resolveOpen) {
    if (!resolveTargets.length) {
      resolveDisabledReason = "Нет заметок для разбора";
    } else if (domainsStatus === "loading") {
      resolveDisabledReason = "Домены загружаются";
    } else if (domainsStatus === "error") {
      resolveDisabledReason = "Не удалось загрузить домены. Повторите попытку.";
    } else if (!resolveChoice.domain) {
      resolveDisabledReason = "Выберите домен";
    }
  }

  async function onAcceptObserved() {
    if (!props.token || !observedSuggestion || observedBusy) return;
    setObservedBusy(true);
    try {
      await acceptObservedPattern(props.token, observedSuggestion.id);
      setObservedSuggestion(null);
      await loadPreview();
    } finally {
      setObservedBusy(false);
    }
  }

  async function onDismissObserved() {
    if (!props.token || !observedSuggestion || observedBusy) return;
    setObservedBusy(true);
    try {
      await dismissObservedPattern(props.token, observedSuggestion.id);
      setObservedSuggestion(null);
    } finally {
      setObservedBusy(false);
    }
  }

  async function onIgnoreObserved() {
    if (!props.token || !observedSuggestion || observedBusy) return;
    setObservedBusy(true);
    try {
      await ignoreObservedPattern(props.token, observedSuggestion.id);
      setObservedSuggestion(null);
    } finally {
      setObservedBusy(false);
    }
  }
  const focusTitle = useMemo(() => {
    if (!focusId) return "";
    const note = focusNote || noteById.get(focusId) || (focusItem ? { ...focusItem, id: focusId } : { id: focusId });
    return getNoteLabel(note);
  }, [focusId, focusItem, focusNote, noteById]);
  const focusDiagnostics = useMemo(() => {
    if (!focusItem) return null;
    const confidenceValue = typeof focusItem.confidence === "number" ? focusItem.confidence.toFixed(2) : null;
    const conflictReason = focusItem.conflict_reason;
    const explanations = focusItem.explanations ?? [];
    if (!confidenceValue && !conflictReason && !explanations.length) return null;
    return { confidenceValue, conflictReason, explanations };
  }, [focusItem]);
  const focusVisual = useMemo(() => {
    if (!focusId) return null;
    const note = focusNote || noteById.get(focusId) || null;
    return focusItem ? getNoteVisual(focusItem, note) : { kind: "text", icon: "📝" };
  }, [focusId, focusItem, focusNote, noteById]);
  const showFocusBack = focusIds.length > 1 && focusView === "player" && focusReturnView === "list";

  function setSelectedFor(noteId: number, checked: boolean) {
    setSelected((prev) => {
      const next = { ...prev };
      if (checked) next[noteId] = true;
      else delete next[noteId];
      return next;
    });
    setSelectionBarHidden(false);
  }

  function selectAllVisible() {
    const next: Record<number, true> = {};
    for (const item of filteredItems) {
      const id = item.note_id ?? 0;
      if (id) next[id] = true;
    }
    setSelected(next);
    setSelectionBarHidden(false);
  }

  function clearSelection() {
    setSelected({});
    setSelectionBarHidden(false);
  }

  function openArchiveConfirm(noteIds: number[]) {
    if (!noteIds.length) return;
    setConfirmArchive({ open: true, noteIds });
  }

  async function loadMorePreview() {
    if (loadMoreBusy) return;
    const next = Math.min(previewLimit + PREVIEW_PAGE_STEP, PREVIEW_MAX_LIMIT);
    if (next <= previewLimit) return;
    setLoadMoreBusy(true);
    try {
      setPreviewLimit(next);
      await loadPreview(next);
    } finally {
      setLoadMoreBusy(false);
    }
  }

  async function applyBulkIgnore(noteIds: number[]) {
    if (!props.token || actionBusy || !noteIds.length) return;
    const focusActionType = focusIds.length > 1 ? "bulk-ignore" : "ignore";
    setPendingFocusAction(focusActionType, noteIds);
    setActionBusy(true);
    try {
      const targets = [...noteIds];
      const result = await runBulkOperation(
        targets,
        (id) => ignoreAutoSort(props.token, { note_id: id, ignored: true }),
        "Не удалось применить игнор"
      );

      if (result.failed.length) {
        setBulkReport({ title: "Ошибки при игноре", failed: result.failed });
        setSelected(
          result.failed.reduce<Record<number, true>>((acc, entry) => {
            acc[entry.id] = true;
            return acc;
          }, {})
        );
        setSelectionBarHidden(false);
        if (focusIds.length) {
          triggerFocusShake(result.failed.map((entry) => entry.id));
          showToast("?? ???????, ?????????? ??? ???.");
        }
      } else {
        setBulkReport(null);
        clearSelection();
      }

      await loadPreview();

      if (result.succeeded.length) {
        const message = result.failed.length
          ? `Игнор: ${result.succeeded.length}, ошибки: ${result.failed.length}`
          : `Игнор: ${result.succeeded.length}`;
        showToast(message, async () => {
          for (const id of result.succeeded) {
            await ignoreAutoSort(props.token, { note_id: id, ignored: false });
          }
          await loadPreview();
          showToast("Откат выполнен.");
        });
      } else if (result.failed.length) {
        showToast("Не удалось применить игнор.");
      }
      return result;
    } finally {
      setActionBusy(false);
      clearPendingFocusAction();
    }
  }

  async function applyBulkArchive(noteIds: number[]) {
    if (!props.token || actionBusy || !noteIds.length) return;
    const focusActionType = focusIds.length > 1 ? "bulk-archive" : "archive";
    setPendingFocusAction(focusActionType, noteIds);
    setActionBusy(true);
    try {
      const targets = [...noteIds];
      const result = await runBulkOperation(
        targets,
        (id) => archiveNote(props.token, id),
        "Не удалось архивировать"
      );

      if (result.failed.length) {
        setBulkReport({ title: "Ошибки при архивировании", failed: result.failed });
        setSelected(
          result.failed.reduce<Record<number, true>>((acc, entry) => {
            acc[entry.id] = true;
            return acc;
          }, {})
        );
        setSelectionBarHidden(false);
        if (focusIds.length) {
          triggerFocusShake(result.failed.map((entry) => entry.id));
          showToast("?? ???????, ?????????? ??? ???.");
        }
      } else {
        setBulkReport(null);
        clearSelection();
      }

      await loadPreview();

      if (result.succeeded.length) {
        const message = result.failed.length
          ? `Архив: ${result.succeeded.length}, ошибки: ${result.failed.length}`
          : `Архив: ${result.succeeded.length}`;
        showToast(message, async () => {
          for (const id of result.succeeded) {
            await unarchiveNote(props.token, id);
          }
          await loadPreview();
          showToast("Откат выполнен.");
        });
      } else if (result.failed.length) {
        showToast("Не удалось архивировать.");
      }
      return result;
    } finally {
      setActionBusy(false);
      clearPendingFocusAction();
    }
  }

  async function confirmArchiveApply() {
    if (!confirmArchive.noteIds.length) return;
    const ids = [...confirmArchive.noteIds];
    setConfirmArchive({ open: false, noteIds: [] });
    const focusActionType = focusIds.length > 1 ? "bulk-archive" : "archive";
    setPendingFocusAction(focusActionType, ids);
    const result = await applyBulkArchive(ids);
    clearPendingFocusAction();
    if (!result) return;
    if (result.failed.length && focusIds.length) {
      triggerFocusShake(result.failed.map((entry) => entry.id));
      showToast("Не удалось, попробуйте ещё раз.");
    }
    if (focusIds.length) {
      if (!result.failed.length) {
        animateFocusRemoval(ids, () => closeFocus());
      } else if (result.succeeded.length) {
        animateFocusRemoval(result.succeeded, () => dropFocusIds(result.succeeded));
      }
    }
  }

  async function applyBulkDelete(noteIds: number[]) {
    if (!props.token || actionBusy || !noteIds.length) return;
    const focusActionType = focusIds.length > 1 ? "bulk-delete" : "delete";
    setPendingFocusAction(focusActionType, noteIds);
    setActionBusy(true);
    try {
      const targets = [...noteIds];
      const result = await runBulkOperation(
        targets,
        (id) => deleteNote(props.token, id),
        "Не удалось удалить"
      );
      setConfirmDelete({ open: false, noteIds: [] });
      const focusNoteId = focusId;
      if (result.succeeded.length) {
        const playerSingle =
          focusView === "player" &&
          focusNoteId &&
          result.succeeded.length === 1 &&
          result.succeeded[0] === focusNoteId &&
          focusIds.length > 1;
        if (playerSingle) {
          animateFocusRemoval([focusNoteId], () => advanceFocusAfterRemoval(focusNoteId));
        } else if (focusNoteId && result.succeeded.includes(focusNoteId)) {
          animateFocusRemoval([focusNoteId], () => closeFocus());
        } else if (focusIds.length) {
          animateFocusRemoval(result.succeeded, () => dropFocusIds(result.succeeded));
        }
      }

      if (result.failed.length) {
        setBulkReport({ title: "Ошибки при удалении", failed: result.failed });
        setSelected(
          result.failed.reduce<Record<number, true>>((acc, entry) => {
            acc[entry.id] = true;
            return acc;
          }, {})
        );
        setSelectionBarHidden(false);
        if (focusIds.length) {
          triggerFocusShake(result.failed.map((entry) => entry.id));
          showToast("?? ???????, ?????????? ??? ???.");
        }
      } else {
        setBulkReport(null);
        clearSelection();
      }
      await loadPreview();
      if (result.succeeded.length) {
        const message = result.failed.length
          ? `Удалено: ${result.succeeded.length}, ошибки: ${result.failed.length}`
          : `Удалено: ${result.succeeded.length}`;
        showToast(message, async () => {
          for (const id of result.succeeded) {
            await restoreNote(props.token, id);
          }
          await loadPreview();
          showToast("Откат выполнен.");
        });
      } else if (result.failed.length) {
        showToast("Не удалось удалить.");
      }
      return result;
    } finally {
      setActionBusy(false);
      clearPendingFocusAction();
    }
  }

  async function applyBulkTag(noteIds: number[]) {
    const normalized = normalizeTagName(tagValue);
    if (!props.token || actionBusy || !noteIds.length || !normalized) return;
    if (isSystemTag(normalized)) {
      showToast("Системные типы нельзя назначать вручную.");
      return;
    }
    setActionBusy(true);
    try {
      const targets = [...noteIds];
      const result = await runBulkOperation(
        targets,
        (id) => addTag(props.token, id, normalized),
        "Не удалось добавить тег"
      );
      setTagValue("");
      setTagModal({ open: false, noteIds: [] });

      if (focusIds.length && result.succeeded.length) {
        triggerFocusPulse(result.succeeded);
      }

      if (result.failed.length) {
        setBulkReport({ title: "Ошибки при добавлении тега", failed: result.failed });
        setSelected(
          result.failed.reduce<Record<number, true>>((acc, entry) => {
            acc[entry.id] = true;
            return acc;
          }, {})
        );
        setSelectionBarHidden(false);
        if (focusIds.length) {
          triggerFocusShake(result.failed.map((entry) => entry.id));
          showToast("?? ???????, ?????????? ??? ???.");
        }
      } else {
        setBulkReport(null);
        clearSelection();
      }

      await loadPreview();
      if (result.succeeded.length) {
        setPreviewItems((prev) =>
          prev.map((item) => {
            const id = item.note_id ?? 0;
            if (!id || !result.succeeded.includes(id)) return item;
            const merged = Array.from(new Set([...(item.tags_to_add ?? []), normalized]));
            return { ...item, tags_to_add: merged };
          })
        );
        setLocalTags((prev) => {
          const next: Record<number, string[]> = { ...prev };
          for (const id of result.succeeded) {
            const existing = next[id] ?? [];
            if (!existing.includes(normalized)) next[id] = [...existing, normalized];
          }
          return next;
        });

        const message = result.failed.length
          ? `Тег: ${normalized} (${result.succeeded.length}, ошибки: ${result.failed.length})`
          : `Тег добавлен: ${normalized}`;
        showToast(message, async () => {
          for (const id of result.succeeded) {
            await removeTag(props.token, id, normalized);
          }
          await loadPreview();
          showToast("Откат выполнен.");
        });
      } else if (result.failed.length) {
        showToast("Не удалось добавить тег.");
      }
      return result;
    } finally {
      setActionBusy(false);
      clearPendingFocusAction();
    }
  }

  function openFocusIds(ids: number[], startId?: number) {
    if (!ids.length) return;
    const index = startId ? Math.max(0, ids.indexOf(startId)) : 0;
    setFocusIds(ids);
    setFocusIndex(index >= 0 ? index : 0);
    setFocusView(ids.length > 5 ? "list" : "player");
    setFocusReturnView(ids.length > 1 ? "list" : null);
  }

  function openFocus(item: PreviewItem) {
    const noteId = item.note_id ?? 0;
    if (!noteId) return;
    const useSelection = selectedIds.length && selectedIds.includes(noteId);
    const ids = useSelection ? selectedIds : [noteId];
    openFocusIds(ids, noteId);
  }

  function closeFocus() {
    setFocusIds([]);
    setFocusIndex(0);
    setFocusView("player");
    setFocusNote(null);
    setFocusBusy(false);
    setFocusReturnView(null);
    setFocusPendingAction(null);
    setFocusPressedAction(null);
    setFocusPulseIds({});
    setFocusShakeIds({});
    setRemovingIds({});
  }

  function dropFocusIds(ids: number[]) {
    if (!ids.length) return;
    const removeSet = new Set(ids);
    setFocusIds((prev) => {
      if (!prev.length) return prev;
      const currentId = prev[focusIndex];
      const nextIds = prev.filter((id) => !removeSet.has(id));
      if (!nextIds.length) {
        setFocusIndex(0);
        setFocusView("player");
        setFocusNote(null);
        setFocusBusy(false);
        setFocusReturnView(null);
        return [];
      }
      const currentIndex = prev.indexOf(currentId);
      if (removeSet.has(currentId)) {
        setFocusIndex(Math.min(currentIndex, nextIds.length - 1));
      } else {
        const removedBefore = prev.slice(0, currentIndex).filter((id) => removeSet.has(id)).length;
        setFocusIndex(Math.max(0, currentIndex - removedBefore));
      }
      if (nextIds.length <= 1) {
        setFocusReturnView(null);
      }
      return nextIds;
    });
  }

  function animateFocusRemoval(ids: number[], onComplete: () => void) {
    if (!ids.length) return;
    setRemovingIds((prev) => {
      const next = { ...prev };
      for (const id of ids) next[id] = true;
      return next;
    });
    window.setTimeout(() => {
      onComplete();
      setRemovingIds((prev) => {
        const next = { ...prev };
        for (const id of ids) delete next[id];
        return next;
      });
    }, FOCUS_REMOVE_ANIM_MS);
  }

  function triggerFocusPress(action: string) {
    setFocusPressedAction(action);
    window.setTimeout(() => {
      setFocusPressedAction((prev) => (prev === action ? null : prev));
    }, FOCUS_PRESS_MS);
  }

  function triggerFocusPulse(ids: number[]) {
    if (!ids.length) return;
    setFocusPulseIds((prev) => {
      const next = { ...prev };
      for (const id of ids) next[id] = true;
      return next;
    });
    window.setTimeout(() => {
      setFocusPulseIds((prev) => {
        const next = { ...prev };
        for (const id of ids) delete next[id];
        return next;
      });
    }, FOCUS_PULSE_MS);
  }

  function triggerFocusShake(ids: number[]) {
    if (!ids.length) return;
    setFocusShakeIds((prev) => {
      const next = { ...prev };
      for (const id of ids) next[id] = true;
      return next;
    });
    window.setTimeout(() => {
      setFocusShakeIds((prev) => {
        const next = { ...prev };
        for (const id of ids) delete next[id];
        return next;
      });
    }, FOCUS_SHAKE_MS);
  }

  function setPendingFocusAction(type: string, ids: number[]) {
    if (!focusIds.length) return;
    setFocusPendingAction({ type, ids });
  }

  function clearPendingFocusAction() {
    setFocusPendingAction(null);
  }

  function advanceFocusAfterRemoval(removedId: number) {
    setFocusIds((prev) => {
      const currentIndex = prev.indexOf(removedId);
      if (currentIndex === -1) return prev;
      const nextIds = prev.filter((id) => id !== removedId);
      if (!nextIds.length) {
        setFocusIndex(0);
        setFocusView("player");
        return [];
      }
      const nextIndex = Math.min(Math.max(currentIndex, 0), nextIds.length - 1);
      setFocusIndex(nextIndex);
      return nextIds;
    });
    setSelected((prev) => {
      if (!prev[removedId]) return prev;
      const next = { ...prev };
      delete next[removedId];
      return next;
    });
  }

  useEffect(() => {
    if (!focusId || focusView !== "player") {
      setFocusNote(null);
      setFocusBusy(false);
      return;
    }
    let cancelled = false;
    setFocusBusy(true);
    void (async () => {
      try {
        const note = await getNote(props.token, focusId);
        if (!cancelled) setFocusNote(note);
      } catch (e: any) {
        if (!cancelled) {
          showToast(formatErrorMessage(e, "Не удалось загрузить детали заметки"));
        }
      } finally {
        if (!cancelled) setFocusBusy(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [focusId, focusView, props.token]);

  function focusArchive() {
    if (!focusId) return;
    openArchiveConfirm([focusId]);
  }

  async function focusIgnore() {
    if (!focusItem) return;
    const removedId = focusItem.note_id ?? 0;
    if (!removedId) return;
    setPendingFocusAction("ignore", [removedId]);
    const ok = await onIgnore(focusItem, true);
    clearPendingFocusAction();
    if (!ok) {
      triggerFocusShake([removedId]);
      return;
    }
    animateFocusRemoval([removedId], () => advanceFocusAfterRemoval(removedId));
  }

  function focusResolve() {
    if (!focusItem) return;
    setResumeFocus({ ids: focusIds, index: focusIndex });
    closeFocus();
    openResolve(focusItem);
  }

  function focusResolveBulk() {
    if (!focusIds.length) return;
    closeFocus();
    openResolveBulk(focusIds);
  }

  function focusTag() {
    if (!focusId) return;
    setTagModal({ open: true, noteIds: [focusId] });
  }

  function focusDelete() {
    if (!focusId) return;
    setConfirmDelete({ open: true, noteIds: [focusId] });
  }

  function applyFocusBulkArchive() {
    if (!focusIds.length) return;
    openArchiveConfirm(focusIds);
  }

  async function applyFocusBulkIgnore() {
    if (!focusIds.length) return;
    setPendingFocusAction("bulk-ignore", focusIds);
    const result = await applyBulkIgnore(focusIds);
    clearPendingFocusAction();
    if (!result) return;
    if (result.failed.length) {
      triggerFocusShake(result.failed.map((entry) => entry.id));
      showToast("Не удалось, попробуйте ещё раз.");
    }
    if (!result.failed.length) {
      animateFocusRemoval(result.succeeded, () => closeFocus());
    } else {
      animateFocusRemoval(result.succeeded, () => dropFocusIds(result.succeeded));
    }
  }


  return (
    <AppShell
      title="Ручная очередь"
      right={
        <Button
          variant="ghost"
          onClick={() => nav("/")}
          aria-label="Close"
          className="h-9 w-10 justify-center px-0"
          style={{ border: "none", boxShadow: "none" }}
          disabled={actionBusy}
        >
          X
        </Button>
      }
      back
      backFallback="/"
    >
      <div className="col" data-testid="manual-queue">
        {observedSuggestion ? (
          <Card className="p-3" data-testid="observed-pattern-banner">
            <div style={{ fontWeight: 700 }}>
              Вы {observedSuggestion.count} раз перемещали файлы {observedSuggestion.file_kind} в "{observedSuggestion.target.title}".
            </div>
            <div className="row" style={{ gap: 10, marginTop: 10 }}>
              <Button
                data-testid="observed-pattern-accept"
                onClick={onAcceptObserved}
                disabled={observedBusy}
              >
                Создать правило
              </Button>
              <Button
                data-testid="observed-pattern-dismiss"
                variant="secondary"
                onClick={onDismissObserved}
                disabled={observedBusy}
              >
                Не сейчас
              </Button>
              <Button
                data-testid="observed-pattern-ignore"
                variant="ghost"
                onClick={onIgnoreObserved}
                disabled={observedBusy}
              >
                Не предлагать
              </Button>
            </div>
          </Card>
        ) : null}
        <div className="row" style={{ gap: 10, alignItems: "center" }}>
          <Input
            data-testid="manual-search"
            placeholder="Поиск по очереди"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Button variant="secondary" onClick={() => setFiltersOpen(true)} aria-expanded={filtersOpen}>
            Фильтры ▾
          </Button>
          <Button variant="secondary" onClick={() => void loadPreview()} disabled={loading}>
            Обновить
          </Button>
        </div>

        <SideSheet isOpen={filtersOpen} onClose={closeFilters} title="Фильтры">
          <div className="col" style={{ gap: 16 }}>
            <div>
              <div className="text-xs uppercase tracking-widest text-white/40">Показ</div>
              <label className="mt-2 flex items-center gap-2 text-sm text-white/80">
                <input
                  type="checkbox"
                  checked={draftShowIgnored}
                  onChange={(e) => setDraftShowIgnored(e.target.checked)}
                  className="accent-white"
                />
                Показывать игнор
              </label>
            </div>

            <div>
              <div className="text-xs uppercase tracking-widest text-white/40">Сортировка</div>
              <div className="mt-2 flex flex-col gap-2">
                {SORT_OPTIONS.map((opt) => (
                  <label key={opt.value} className="flex items-center gap-2 text-sm text-white/80">
                    <input
                      type="radio"
                      name="process-sort"
                      value={opt.value}
                      checked={draftSortMode === opt.value}
                      onChange={() => setDraftSortMode(opt.value)}
                      className="accent-white"
                    />
                    {opt.label}
                  </label>
                ))}
              </div>
            </div>

            <div className="row" style={{ gap: 10, marginTop: 8 }}>
              <Button variant="secondary" onClick={resetProcessFilters}>
                Сбросить всё
              </Button>
              <Button onClick={applyProcessFilters}>
                Применить
              </Button>
            </div>
          </div>
        </SideSheet>

        {mode === "selection" && !selectionBarHidden ? (
          <div className="selectionOverlay" data-testid="selection-toolbar">
            <Card className="p-3 selectionCard">
              <div className="row" style={{ gap: 8, alignItems: "center", flexWrap: "wrap" }} data-testid="selection-actionbar">
                <div data-testid="selection-count">Выбрано: {selectedIds.length}</div>
                <Button
                  data-testid="action-selectall"
                  variant="ghost"
                  title={allVisibleSelected ? "Снять выделение" : "Выбрать все"}
                  onClick={allVisibleSelected ? clearSelection : selectAllVisible}
                  disabled={actionBusy || !filteredItems.length}
                >
                  ✓
                </Button>
                <Button
                  data-testid="action-clear-selection"
                  variant="ghost"
                  title="Снять выделение"
                  onClick={clearSelection}
                  disabled={actionBusy}
                >
                  X
                </Button>
                <Button
                  data-testid="selection-tag"
                  variant="ghost"
                  title="Тег"
                  onClick={() => setTagModal({ open: true, noteIds: selectedIds })}
                  disabled={actionBusy}
                >
                  🏷
                </Button>
                <Button
                  data-testid="action-focus"
                  variant="ghost"
                  title={focusLayout === "player" ? "Фокус (плеер)" : "Фокус (список)"}
                  onClick={() => openFocusIds(selectedIds)}
                  disabled={actionBusy || !focusEnabled}
                >
                  👁
                </Button>
                <Button
                  data-testid="selection-archive"
                  variant="ghost"
                  title="Архив"
                  onClick={() => openArchiveConfirm(selectedIds)}
                  disabled={actionBusy}
                >
                  📦
                </Button>
                <Button
                  data-testid="selection-ignore"
                  variant="ghost"
                  title="Игнор"
                  onClick={() => void applyBulkIgnore(selectedIds)}
                  disabled={actionBusy}
                >
                  🚫
                </Button>
                <Button
                  data-testid="selection-delete"
                  variant="ghost"
                  title="Удалить"
                  onClick={() => setConfirmDelete({ open: true, noteIds: selectedIds })}
                  disabled={actionBusy}
                >
                  🗑
                </Button>
              </div>
            </Card>
          </div>
        ) : null}

        {resolveReport ? (
          <Card className="p-3" style={{ marginTop: 10 }} data-testid="resolve-report">
            <div style={{ fontWeight: 700 }}>Ошибки разбора</div>
            <details style={{ marginTop: 8 }}>
              <summary className="small">Показать ошибки</summary>
              <div className="col" style={{ gap: 4, marginTop: 6 }}>
                {resolveReport.failed.map((entry) => (
                  <div key={entry.id} className="small">
                    #{entry.id}: {entry.error}
                  </div>
                ))}
              </div>
            </details>
            <div className="row" style={{ marginTop: 10 }}>
              <Button variant="secondary" onClick={() => setResolveReport(null)}>
                Закрыть
              </Button>
            </div>
          </Card>
        ) : null}

        {bulkReport ? (
          <Card className="p-3" style={{ marginTop: 10 }} data-testid="bulk-report">
            <div style={{ fontWeight: 700 }}>{bulkReport.title}</div>
            <details style={{ marginTop: 8 }}>
              <summary className="small">Показать ошибки</summary>
              <div className="col" style={{ gap: 4, marginTop: 6 }}>
                {bulkReport.failed.map((entry) => (
                  <div key={entry.id} className="small">
                    #{entry.id}: {entry.error}
                  </div>
                ))}
              </div>
            </details>
            <div className="row" style={{ marginTop: 10 }}>
              <Button variant="secondary" onClick={() => setBulkReport(null)}>
                Закрыть
              </Button>
            </div>
          </Card>
        ) : null}

        {loading ? <LoadingCard message="Загрузка ручной очереди..." /> : null}
        {!loading && error ? (
          <ErrorState title="Не удалось загрузить" message={error} actionLabel="Повторить" onAction={() => void loadPreview()} />
        ) : null}

        {!loading && !error && filteredItems.length === 0 ? (
          <EmptyState
            title="Ручная очередь пуста"
            hint={search ? "Ничего не найдено по этому запросу." : "Нет оставшихся элементов."}
          />
        ) : null}

        <div className="col" style={{ marginTop: 12 }} ref={listRef}>
          {virtualGroups.map((group, index) => (
            <Card
              key={group.key}
              className="p-3"
              data-testid={`manual-group-${group.key}`}
              style={{ marginBottom: index < virtualGroups.length - 1 ? VIRTUAL_GROUP_GAP : 0 }}
            >
              <div style={{ fontWeight: 700 }}>{group.label}</div>

              <div className="col" style={{ marginTop: 10 }}>
                {group.topSpacer ? <div style={{ height: group.topSpacer }} /> : null}
                {group.visibleItems.map((item) => {
                  const noteId = item.note_id ?? 0;
                  const note = noteById.get(noteId) ?? null;
                  const label = getNoteLabel({ ...item, ...(note ?? {}), id: noteId });
                  const metaSource = getSourceLabel(item, note);
                  const metaTime = formatShortDate(note?.created_at ?? "");
                  const meta = [metaSource, metaTime].filter(Boolean).join(" · ");
                  const suggestionTag = getSuggestionTag(item, note);
                  const hasSuggestion = Boolean(suggestionTag) && hasHardSignal(item, note);
                  const statusLabel = hasSuggestion ? `→ ${suggestionTag}` : "Без правила";
                  const visual = getNoteVisual(item, note);
                  const showThumb = mode === "queue" && visual.kind === "image";
                  const isIgnored = !!item.ignored;
                  const ignoreBusy = ignoreBusyId === noteId;
                  const canIgnore = !!noteId && !ignoreBusyId;
                  const checked = !!selected[noteId];
                  const isActive = activeId === noteId;
                  const isQueueMode = mode === "queue";
                  const isSelectionMode = mode === "selection";

                  return (
                    <div
                      key={noteId}
                      className="manualItem"
                      style={{ padding: "4px 0" }}
                      data-testid={`manual-item-${noteId}`}
                      onClick={() => {
                        setActiveId(noteId);
                        if (mode === "selection" && selectedIds.length > 1 && selectedIds.includes(noteId)) {
                          openFocus(item);
                        }
                      }}
                    >
                      <div
                        className={`${isQueueMode ? "fileCard" : "fileRow"}${isActive ? " fileActive" : ""}`}
                        data-testid={isQueueMode ? "file-card" : "file-row"}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          data-testid={`manual-item-checkbox-${noteId}`}
                          onClick={(event) => event.stopPropagation()}
                          onChange={(e) => setSelectedFor(noteId, e.target.checked)}
                        />

                        <div className={isQueueMode ? "fileCardHeader" : "fileRowHeader"}>
                          <FileVisual visual={visual} size={isQueueMode ? 56 : 36} showThumb={showThumb} />
                          <div className="fileMain">
                            <div className="fileTitle" data-testid={`inbox-label-${noteId}`}>
                              {label}
                            </div>
                            {(meta || statusLabel) ? (
                              <div className="fileMeta">
                                {meta}
                                {isSelectionMode ? (
                                  <>
                                    {meta ? " · " : null}
                                    {hasSuggestion ? (
                                      <span data-testid="file-status-suggestion">{statusLabel}</span>
                                    ) : (
                                      <span data-testid="file-status-norule">{statusLabel}</span>
                                    )}
                                  </>
                                ) : null}
                              </div>
                            ) : null}
                            {isQueueMode ? (
                              <>
                                {hasSuggestion ? (
                                  <div className="fileStatus" data-testid="file-status-suggestion">
                                    Предложение: {statusLabel}
                                  </div>
                                ) : (
                                  <div className="fileStatus" data-testid="file-status-norule">
                                    Без правила
                                  </div>
                                )}
                                {!hasSuggestion ? (
                                  <div className="fileHelper" data-testid="file-helper">
                                    {HELPER_NO_RULE}
                                  </div>
                                ) : null}
                                {item.needs_review ? (
                                  <div className="fileNotice">Нужна проверка</div>
                                ) : null}
                                {isIgnored ? (
                                  <div className="fileNotice muted">игнор</div>
                                ) : null}
                              </>
                            ) : null}
                          </div>
                        </div>

                        {isQueueMode ? (
                          <div className="fileActions">
                            <Button data-testid={`manual-resolve-${noteId}`} onClick={() => openFocus(item)} disabled={!noteId}>
                              Разобрать
                            </Button>
                            <Button
                              variant="secondary"
                              data-testid={`manual-ignore-${noteId}`}
                              onClick={() => void onIgnore(item, !isIgnored)}
                              disabled={!canIgnore || ignoreBusy}
                            >
                              {isIgnored ? "Вернуть" : "Игнор"}
                            </Button>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
                {group.bottomSpacer ? <div style={{ height: group.bottomSpacer }} /> : null}
              </div>
            </Card>
          ))}
        </div>

        {!loading && !error && previewItems.length >= previewLimit && previewLimit < PREVIEW_MAX_LIMIT ? (
          <div style={{ marginTop: 8 }}>
            <Button
              data-testid="manual-load-more"
              onClick={() => void loadMorePreview()}
              disabled={loadMoreBusy}
              variant="secondary"
              style={{ width: "100%" }}
            >
              {loadMoreBusy ? "Загрузка..." : "Показать ещё"}
            </Button>
          </div>
        ) : null}
      </div>

      <ResolveModal
        open={resolveOpen}
        mode={resolveMode}
        noteId={resolveNoteId}
        targetIds={resolveTargetIds}
        domains={domains}
        domainsStatus={domainsStatus}
        domainsError={domainsError}
        rules={resolveRules}
        primaryDomain={resolveItem?.primary_domain}
        previewTitle={resolvePreviewTitle}
        previewSubtitle={resolvePreviewSubtitle}
        domainsMessage={null}
        choice={resolveChoice}
        busy={resolveLoading}
        error={resolveError}
        applyDisabledReason={resolveDisabledReason}
        topAligned
        onRetryDomains={loadDomains}
        onClose={closeResolve}
        onApply={onResolveApply}
        onChange={updateResolveChoice}
      />

      <ConfirmSheet
        open={!!ruleSuggestion}
        title={
          ruleSuggestion?.domain
            ? `Добавить правило для ${ruleSuggestion.domain}?`
            : "Добавить правило?"
        }
        confirmText="Создать правило"
        testId="rule-suggestion"
        onCancel={() => setRuleSuggestion(null)}
        onConfirm={() => void applyRuleSuggestion()}
      />

      <SideSheet
        isOpen={focusIds.length > 0}
        onClose={closeFocus}
        testId="manual-focus"
        closeTestId="manual-focus-close"
        closeLabel="Закрыть"
        ariaBusy={Boolean(focusPendingAction)}
        header={
          <div className="row" style={{ alignItems: "center", gap: 8 }}>
            {showFocusBack ? (
              <Button
                data-testid="focus-back"
                variant="ghost"
                onClick={() => {
                  setFocusReturnView("list");
                  setFocusView("list");
                }}
              >
                Назад
              </Button>
            ) : null}
            <div data-testid="focus-header">
              <div style={{ fontWeight: 800 }} data-testid="focus-title">
                {focusId
                  ? focusView === "player" && focusCount > 1
                    ? `Фокус #${focusId} (${focusIndex + 1}/${focusCount})`
                    : `Фокус #${focusId}`
                  : "Фокус"}
              </div>
            </div>
          </div>
        }
      >
        <div className="small" style={{ marginTop: 4 }} data-testid="focus-subtitle">
          {focusTitle}
        </div>

        {focusView === "list" ? (
          <>
            <div className="small" style={{ marginTop: 6 }} data-testid="manual-focus-list-count">
              {focusCount} элементов
            </div>
            <div className="focusList" data-testid="focus-list">
              {focusIds.map((id, index) => {
                const item = previewItems.find((entry) => entry.note_id === id);
                const note = noteById.get(id) ?? null;
                const rawTitle = note?.text_preview || note?.title || item?.reason || "";
                const cleanedTitle = rawTitle ? formatFocusItemTitle(rawTitle) : "";
                const title = cleanedTitle || getNoteLabel({ ...item, ...(noteById.get(id) ?? {}), id });
                const metaSource = getSourceLabel(item ?? null, note);
                const metaTime = formatShortDate(note?.created_at ?? "");
                const meta = [metaSource, metaTime].filter(Boolean).join(" · ");
                const visual = item ? getNoteVisual(item, note) : { kind: "text", icon: "📄" };
                const seedInfo = getSeedInfo(rawTitle);
                const isCurrent = id === focusId;
                const isRemoving = !!removingIds[id];
                const isPending = focusPendingIds.includes(id);
                const isPulse = !!focusPulseIds[id];
                const isShake = !!focusShakeIds[id];
                return (
                  <div
                    key={id}
                    className={`focusListItem${isCurrent ? " focusListItemActive" : ""}${isRemoving ? " focusListItemRemoving" : ""}${isPending ? " focusListItemPending" : ""}${isPulse ? " focusListItemPulse" : ""}${isShake ? " focusListItemShake" : ""}`}
                    data-testid="focus-list-row"
                    aria-busy={isPending ? "true" : undefined}
                    onClick={() => {
                      setFocusIndex(index);
                      if (focusIds.length > 1) setFocusReturnView("list");
                      setFocusView("player");
                    }}
                  >
                    <div className="focusVisualWrap">
                      <FileVisual visual={visual} size={isCurrent ? 32 : 28} showThumb={visual.kind === "image"} />
                      {seedInfo ? (
                        <span
                          className="seedBadge"
                          title={`Добавлено системой (seed: ${seedInfo.type})`}
                          aria-label={`Добавлено системой (seed: ${seedInfo.type})`}
                        >
                          {seedInfo.icon}
                        </span>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      className="focusListSelect"
                      data-testid={`manual-focus-list-item-${id}`}
                      onClick={(event) => event.preventDefault()}
                    >
                      <span className="focusListTitle" data-testid={`focus-list-label-${id}`}>
                        {title}
                        {isPulse ? <span className="focusRowCheck" aria-hidden="true">{"✓"}</span> : null}
                      </span>
                      {meta ? (
                        <span className="focusListMeta">
                          {meta}
                          {isPending ? <span className="focusRowSpinner" aria-hidden="true" /> : null}
                        </span>
                      ) : isPending ? (
                        <span className="focusListMeta">
                          <span className="focusRowSpinner" aria-hidden="true" />
                        </span>
                      ) : null}
                    </button>
                    {isPending ? <span className="focusRowProgress" aria-hidden="true" /> : null}
                  </div>
                );
              })}
            </div>

            <div className="row focusActions" style={{ marginTop: 14, gap: 8 }}>
              <Button
                data-testid="manual-focus-bulk-resolve"
                onClick={() => {
                  triggerFocusPress("bulk-resolve");
                  focusResolveBulk();
                }}
                disabled={focusActionBusy}
                title="Применить (Enter)"
                aria-label="Применить"
                aria-busy={focusPendingType === "bulk-resolve" ? "true" : undefined}
                className={`focusIconButton${focusPressedAction === "bulk-resolve" ? " focusIconPressed" : ""}`}
              >
                {focusPendingType === "bulk-resolve" ? <span className="focusIconSpinner" aria-hidden="true" /> : "✓"}
              </Button>
              <Button
                data-testid="manual-focus-bulk-tag"
                variant="secondary"
                onClick={() => {
                  triggerFocusPress("bulk-tag");
                  setTagModal({ open: true, noteIds: focusIds });
                }}
                title="Тег (T)"
                aria-label="Тег"
                aria-busy={focusPendingType === "bulk-tag" ? "true" : undefined}
                disabled={focusActionBusy}
                className={`focusIconButton${focusMulti ? " focusIconEmphasis" : ""}${focusPressedAction === "bulk-tag" ? " focusIconPressed" : ""}`}
              >
                {focusPendingType === "bulk-tag" ? <span className="focusIconSpinner" aria-hidden="true" /> : "🏷️"}
              </Button>
              <Button
                data-testid="manual-focus-bulk-archive"
                variant="secondary"
                onClick={() => {
                  triggerFocusPress("bulk-archive");
                  applyFocusBulkArchive();
                }}
                disabled={focusActionBusy}
                title="Архив (A)"
                aria-label="Архив"
                aria-busy={focusPendingType === "bulk-archive" ? "true" : undefined}
                className={`focusIconButton${focusMulti ? " focusIconEmphasis" : ""}${focusPressedAction === "bulk-archive" ? " focusIconPressed" : ""}`}
              >
                {focusPendingType === "bulk-archive" ? <span className="focusIconSpinner" aria-hidden="true" /> : "📦"}
              </Button>
              <Button
                data-testid="manual-focus-bulk-ignore"
                onClick={() => {
                  triggerFocusPress("bulk-ignore");
                  applyFocusBulkIgnore();
                }}
                disabled={focusActionBusy}
                title="Игнор (I)"
                aria-label="Игнор"
                aria-busy={focusPendingType === "bulk-ignore" ? "true" : undefined}
                className={`focusIconButton${focusPressedAction === "bulk-ignore" ? " focusIconPressed" : ""}`}
              >
                {focusPendingType === "bulk-ignore" ? <span className="focusIconSpinner" aria-hidden="true" /> : "🚫"}
              </Button>
              <Button
                data-testid="manual-focus-bulk-delete"
                variant="secondary"
                onClick={() => {
                  triggerFocusPress("bulk-delete");
                  setConfirmDelete({ open: true, noteIds: focusIds });
                }}
                disabled={focusActionBusy}
                title="Удалить (D)"
                aria-label="Удалить"
                aria-busy={focusPendingType === "bulk-delete" ? "true" : undefined}
                className={`focusIconButton${focusPressedAction === "bulk-delete" ? " focusIconPressed" : ""}`}
              >
                {focusPendingType === "bulk-delete" ? <span className="focusIconSpinner" aria-hidden="true" /> : "🗑️"}
              </Button>
              <Button
                data-testid="focus-create-rule"
                variant="secondary"
                onClick={() => {
                  triggerFocusPress("create-rule");
                  openCreateRule();
                }}
                disabled={!focusCount || focusActionBusy}
                title="Создать правило"
                aria-label="Создать правило"
                aria-busy={focusPendingType === "create-rule" ? "true" : undefined}
                className={`focusIconButton${focusSingle ? " focusIconPrimary" : ""}${focusPressedAction === "create-rule" ? " focusIconPressed" : ""}`}
              >
                {focusPendingType === "create-rule" ? <span className="focusIconSpinner" aria-hidden="true" /> : "✚"}
              </Button>
            </div>
          </>
        ) : (
          <>
            {focusCount > 1 ? (
              <div className="row" style={{ alignItems: "center", justifyContent: "space-between", marginTop: 8 }}>
                <div className="small" data-testid="manual-focus-count">
                  {focusIndex + 1} / {focusCount}
                </div>
                <div className="row" style={{ gap: 6 }}>
                  <Button
                    data-testid="manual-focus-prev"
                    variant="secondary"
                    onClick={() => setFocusIndex((prev) => Math.max(0, prev - 1))}
                    disabled={focusIndex <= 0}
                  >
                    Назад
                  </Button>
                  <Button
                    data-testid="manual-focus-next"
                    variant="secondary"
                    onClick={() => setFocusIndex((prev) => Math.min(focusCount - 1, prev + 1))}
                    disabled={focusIndex >= focusCount - 1}
                  >
                    Вперёд
                  </Button>
                </div>
              </div>
            ) : null}

            <div style={{ marginTop: 10 }} data-testid="focus-player">
              {focusNote ? (
                <>
                  <div className="row" style={{ alignItems: "center", gap: 8 }}>
                    {focusVisual ? <FileVisual visual={focusVisual} size={32} showThumb={false} /> : null}
                    {focusPendingIds.includes(focusId) ? <span className="focusRowSpinner" aria-hidden="true" /> : null}
                    <div className="small">
                      {focusNote.type.toUpperCase()} - {new Date(focusNote.created_at).toLocaleString()}
                    </div>
                  </div>
                  {focusNote.file_name ? (
                    <div className="small" style={{ marginTop: 6 }}>
                      {focusNote.file_name}{focusNote.mime ? ` (${focusNote.mime})` : ""}
                    </div>
                  ) : null}
                  {getFileKindLabel(focusNote) ? (
                    <div className="small muted" style={{ marginTop: 4 }}>
                      {getFileKindLabel(focusNote)}
                    </div>
                  ) : null}
                  <div style={{ marginTop: 10, fontSize: 15, fontWeight: 600, lineHeight: 1.35 }}>
                    {focusNote.text_preview || "(пусто)"}
                  </div>
                  {focusNote.url ? (
                    <a
                      className="small"
                      href={focusNote.url}
                      target="_blank"
                      rel="noreferrer"
                      style={{ display: "block", marginTop: 10, textDecoration: "underline" }}
                    >
                      {focusNote.url}
                    </a>
                  ) : null}
                  <div className="small" style={{ marginTop: 12 }}>
                    Теги: {Array.from(new Set([...(focusNote.tags ?? []), ...(localTags[focusId] ?? [])])).join(" ") || "-"}
                  </div>
                  {focusDiagnostics ? (
                    <div className="small" style={{ marginTop: 10, color: "#555" }}>
                      {focusDiagnostics.confidenceValue ? (
                        <div>Уверенность: {focusDiagnostics.confidenceValue}</div>
                      ) : null}
                      {focusDiagnostics.conflictReason ? (
                        <div>Причина: {focusDiagnostics.conflictReason}</div>
                      ) : null}
                      {focusDiagnostics.explanations.length ? (
                        <div>Пояснения: {focusDiagnostics.explanations.join("; ")}</div>
                      ) : null}
                    </div>
                  ) : null}
                </>
              ) : (
                <div className="small">{focusBusy ? "Загрузка..." : "Нет деталей"}</div>
              )}
            </div>

            <div className="row focusActions" style={{ marginTop: 14, gap: 8 }}>
              <Button
                data-testid="manual-focus-resolve"
                onClick={() => {
                  triggerFocusPress("resolve");
                  focusResolve();
                }}
                disabled={!focusId || focusActionBusy}
                title="Применить (Enter)"
                aria-label="Применить"
                aria-busy={focusPendingType === "resolve" ? "true" : undefined}
                className={`focusIconButton${focusPressedAction === "resolve" ? " focusIconPressed" : ""}`}
              >
                {focusPendingType === "resolve" ? <span className="focusIconSpinner" aria-hidden="true" /> : "✓"}
              </Button>
              <Button
                data-testid="manual-focus-tag"
                variant="secondary"
                onClick={() => {
                  triggerFocusPress("tag");
                  focusTag();
                }}
                disabled={!focusId || focusActionBusy}
                title="Тег (T)"
                aria-label="Тег"
                aria-busy={focusPendingType === "tag" ? "true" : undefined}
                className={`focusIconButton${focusMulti ? " focusIconEmphasis" : ""}${focusPressedAction === "tag" ? " focusIconPressed" : ""}`}
              >
                {focusPendingType === "tag" ? <span className="focusIconSpinner" aria-hidden="true" /> : "🏷️"}
              </Button>
              <Button
                data-testid="manual-focus-archive"
                variant="secondary"
                onClick={() => {
                  triggerFocusPress("archive");
                  focusArchive();
                }}
                disabled={!focusId || focusActionBusy}
                title="Архив (A)"
                aria-label="Архив"
                aria-busy={focusPendingType === "archive" ? "true" : undefined}
                className={`focusIconButton${focusMulti ? " focusIconEmphasis" : ""}${focusPressedAction === "archive" ? " focusIconPressed" : ""}`}
              >
                {focusPendingType === "archive" ? <span className="focusIconSpinner" aria-hidden="true" /> : "📦"}
              </Button>
              <Button
                data-testid="manual-focus-ignore"
                variant="secondary"
                onClick={() => {
                  triggerFocusPress("ignore");
                  void focusIgnore();
                }}
                disabled={!focusId || focusActionBusy}
                title="Игнор (I)"
                aria-label="Игнор"
                aria-busy={focusPendingType === "ignore" ? "true" : undefined}
                className={`focusIconButton${focusPressedAction === "ignore" ? " focusIconPressed" : ""}`}
              >
                {focusPendingType === "ignore" ? <span className="focusIconSpinner" aria-hidden="true" /> : "🚫"}
              </Button>
              <Button
                data-testid="manual-focus-delete"
                variant="secondary"
                onClick={() => {
                  triggerFocusPress("delete");
                  focusDelete();
                }}
                disabled={!focusId || focusActionBusy}
                title="Удалить (D)"
                aria-label="Удалить"
                aria-busy={focusPendingType === "delete" ? "true" : undefined}
                className={`focusIconButton${focusPressedAction === "delete" ? " focusIconPressed" : ""}`}
              >
                {focusPendingType === "delete" ? <span className="focusIconSpinner" aria-hidden="true" /> : "🗑️"}
              </Button>
              <Button
                data-testid="focus-create-rule"
                variant="secondary"
                onClick={() => {
                  triggerFocusPress("create-rule");
                  openCreateRule();
                }}
                disabled={!focusId || focusActionBusy}
                title="Создать правило"
                aria-label="Создать правило"
                aria-busy={focusPendingType === "create-rule" ? "true" : undefined}
                className={`focusIconButton${focusSingle ? " focusIconPrimary" : ""}${focusPressedAction === "create-rule" ? " focusIconPressed" : ""}`}
              >
                {focusPendingType === "create-rule" ? <span className="focusIconSpinner" aria-hidden="true" /> : "✚"}
              </Button>
            </div>
          </>
        )}
      </SideSheet>

      {createRuleOpen ? (
        <div
          className="sheetBackdrop sheetBackdropTop"
          data-testid="manual-create-rule"
          onClick={closeCreateRule}
          role="dialog"
          aria-modal="true"
        >
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div style={{ fontWeight: 800, marginBottom: 8 }}>Создать правило</div>
            <div className="col" style={{ gap: 8 }}>
              <label className="row" style={{ gap: 8 }}>
                <input
                  type="radio"
                  name="create-rule-mode"
                  checked={createRuleMode === "domain"}
                  onChange={() => setCreateRuleMode("domain")}
                />
                По домену
              </label>
              <label className="row" style={{ gap: 8 }}>
                <input
                  type="radio"
                  name="create-rule-mode"
                  checked={createRuleMode === "type"}
                  onChange={() => setCreateRuleMode("type")}
                />
                По типу файла
              </label>
              <label className="row" style={{ gap: 8 }}>
                <input
                  type="radio"
                  name="create-rule-mode"
                  checked={createRuleMode === "extension"}
                  onChange={() => setCreateRuleMode("extension")}
                />
                По расширению
              </label>
            </div>

            {createRuleMode === "domain" ? (
              <div className="col" style={{ gap: 10, marginTop: 12 }}>
                <div className="small">Домен</div>
                <Input
                  placeholder="example.com"
                  value={createRuleDomain}
                  onChange={(e) => setCreateRuleDomain(e.target.value)}
                />
                <div className="small">Тег</div>
                <Input
                  placeholder="#tag"
                  value={createRuleTag}
                  onChange={(e) => setCreateRuleTag(e.target.value)}
                />
              </div>
            ) : (
              <div className="col" style={{ gap: 10, marginTop: 12 }}>
                <div className="small">
                  {createRuleMode === "type" ? "Тип файла" : "Расширение"}
                </div>
                <Input
                  placeholder={createRuleMode === "type" ? "image/* или audio/*" : ".pdf"}
                  value={createRuleFileKind}
                  onChange={(e) => setCreateRuleFileKind(e.target.value)}
                />
                <div className="small">Папка</div>
                {domains.length ? (
                  <select
                    className="h-11 w-full rounded-xl bg-white border border-black/10 px-3 text-sm shadow-sm"
                    value={createRuleTarget}
                    onChange={(e) => setCreateRuleTarget(e.target.value)}
                  >
                    {domains.map((domain) => (
                      <option key={domain} value={domain}>
                        {domain}
                      </option>
                    ))}
                  </select>
                ) : (
                  <Input
                    placeholder="domain"
                    value={createRuleTarget}
                    onChange={(e) => setCreateRuleTarget(e.target.value)}
                  />
                )}
              </div>
            )}

            {createRuleError ? (
              <div className="small" style={{ marginTop: 10, color: "#b85b00" }}>
                {createRuleError}
              </div>
            ) : null}

            <div className="row" style={{ marginTop: 12, gap: 8 }}>
              <Button variant="secondary" onClick={closeCreateRule} disabled={createRuleBusy}>
                Отмена
              </Button>
              <Button onClick={() => void applyCreateRule()} disabled={createRuleBusy}>
                Сохранить
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {confirmDelete.open ? (
        <div className="sheetBackdrop sheetBackdropTop" data-testid="manual-confirm-delete" onClick={() => setConfirmDelete({ open: false, noteIds: [] })} role="dialog" aria-modal="true">
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div style={{ fontWeight: 800, marginBottom: 8 }}>Удалить выбранные заметки?</div>
            <div className="row" style={{ marginTop: 12 }}>
              <Button
                data-testid="manual-confirm-delete-no"
                style={{ flex: 1 }}
                onClick={() => setConfirmDelete({ open: false, noteIds: [] })}
                disabled={actionBusy}
              >
                Отмена
              </Button>
              <Button
                data-testid="manual-confirm-delete-yes"
                variant="primary"
                style={{ flex: 1 }}
                onClick={() => void applyBulkDelete(confirmDelete.noteIds)}
                disabled={actionBusy}
              >
                Удалить
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      <ConfirmSheet
        open={confirmArchive.open}
        title={
          confirmArchive.noteIds.length > 1
            ? `Отправить в архив ${confirmArchive.noteIds.length} заметок?`
            : "Отправить в архив эту заметку?"
        }
        confirmText="В архив"
        testId="manual-confirm-archive"
        onCancel={() => setConfirmArchive({ open: false, noteIds: [] })}
        onConfirm={() => void confirmArchiveApply()}
      />

      {tagModal.open ? (
        <div className="sheetBackdrop sheetBackdropTop" data-testid="manual-tag-modal" onClick={() => setTagModal({ open: false, noteIds: [] })} role="dialog" aria-modal="true">
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div style={{ fontWeight: 800, marginBottom: 8 }}>Добавить тег</div>
            <Input
              data-testid="manual-tag-input"
              placeholder="#tag"
              value={tagValue}
              onChange={(e) => setTagValue(e.target.value)}
            />
            <div className="row" style={{ marginTop: 12 }}>
              <Button
                data-testid="manual-tag-cancel"
                style={{ flex: 1 }}
                onClick={() => setTagModal({ open: false, noteIds: [] })}
                disabled={actionBusy}
              >
                Отмена
              </Button>
              <Button
                data-testid="manual-tag-apply"
                variant="primary"
                style={{ flex: 1 }}
                onClick={() => void applyBulkTag(tagModal.noteIds)}
                  disabled={actionBusy || !normalizeTagName(tagValue) || isSystemTag(normalizeTagName(tagValue))}
              >
                Применить
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      <ToastUndo
        open={toastOpen}
        message={toastMsg}
        onClose={() => setToastOpen(false)}
        onUndo={undoAction ? () => void runUndo() : undefined}
        undoLabel="Undo"
        disableUndo={!undoAction || undoBusy}
      />
    </AppShell>
  );
}


