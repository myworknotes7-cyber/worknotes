import type { ReactNode } from "react"
import {
  ArchiveIcon,
  FileIcon,
  FileTextIcon,
  ImageIcon,
  Link2Icon,
  QuestionMarkCircledIcon,
  SpeakerLoudIcon,
  VideoIcon,
} from "@radix-ui/react-icons"
import type { ResolveRule } from "../../../components/ResolveModal"
import { getDisplayTitle, type DisplayNote } from "../../../shared/lib/noteDisplay"
import type { NoteItem } from "../../../api/notes"

export type PreviewItemRule = {
  rule_id?: number | null;
  name?: string | null;
  domain?: string | null;
  mode?: "auto" | "suggest" | "manual" | null;
};
export type PreviewItem = {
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
export type GroupKey = "no_rule" | "conflict" | "needs_review";
export type ConfirmState = {
  open: boolean;
  noteIds: number[];
};
export type TagState = {
  open: boolean;
  noteIds: number[];
};
export type SortMode = "newest" | "oldest" | "source";
export type BulkReport = {
  title: string;
  failed: Array<{ id: number; error: string }>;
};
export const GROUPS: Array<{ key: GroupKey; label: string }> = [
  { key: "no_rule", label: "Без правила" },
  { key: "conflict", label: "Конфликт" },
  { key: "needs_review", label: "Нужна проверка" },
];
export const RULE_SUGGESTION_KEY = "manualResolveRuleAutoCounts";
export const RULE_SUGGESTION_THRESHOLD = 3;
export const SYSTEM_TAGS = new Set(["#video", "#audio", "#photo", "#doc", "#linkfile"]);
export const HELPER_NO_RULE =
  "Добавьте правило — и такие файлы будут разбираться автоматически";
export const HARD_EXTENSIONS = new Set([
  ".pdf",
  ".mp3",
  ".png",
  ".mp4",
  ".docx",
  ".xlsx",
  ".pptx",
  ".zip",
]);
export const IMAGE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp"]);
export const AUDIO_EXTENSIONS = new Set([".mp3", ".wav", ".ogg", ".m4a", ".flac"]);
export const VIDEO_EXTENSIONS = new Set([".mp4", ".mov", ".avi", ".mkv", ".webm"]);
export const DOC_EXTENSIONS = new Set([".pdf", ".doc", ".docx", ".ppt", ".pptx", ".xls", ".xlsx"]);
export const ARCHIVE_EXTENSIONS = new Set([".zip", ".rar", ".7z", ".tar", ".gz"]);
export const HARD_DOMAINS = [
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
export const SORT_OPTIONS: Array<{ value: SortMode; label: string }> = [
  { value: "newest", label: "Сначала новые" },
  { value: "oldest", label: "Сначала старые" },
  { value: "source", label: "По источнику" },
];
export const FOCUS_REMOVE_ANIM_MS = 180;
export const FOCUS_PRESS_MS = 140;
export const FOCUS_PULSE_MS = 600;
export const FOCUS_SHAKE_MS = 320;
export const PREVIEW_PAGE_SIZE = 60;
export const PREVIEW_PAGE_STEP = 60;
export const PREVIEW_MAX_LIMIT = 600;
export const VIRTUAL_HEADER_HEIGHT = 34;
export const VIRTUAL_GROUP_GAP = 12;
export const VIRTUAL_OVERSCAN = 6;
export function isSystemTag(tag: string): boolean {
  return SYSTEM_TAGS.has(tag.toLowerCase());
}
export function classifyItem(item: PreviewItem): GroupKey | null {
  export const noRule = item.matched_rule?.rule_id == null && item.selected_rule_id == null;
  if (noRule) return "no_rule";
  if (item.conflict_reason != null) return "conflict";
  if (item.needs_review === true) return "needs_review";
  return null;
}
export function isManualCandidate(item: PreviewItem): boolean {
  return classifyItem(item) !== null;
}
export function matchQuery(item: PreviewItem, query: string): boolean {
  export const normalized = query.trim().toLowerCase();
  if (!normalized) return true;
  export const id = item.note_id != null ? String(item.note_id) : "";
  export const domain = item.primary_domain ?? "";
  export const urls = (item.detected_urls ?? []).join(" ");
  export const tags = (item.tags_to_add ?? []).join(" ");
  export const ruleName = item.matched_rule?.name ?? "";
  export const extra = [item.reason ?? "", ...(item.explanations ?? [])].join(" ");
  export const haystack = [id, domain, urls, tags, ruleName, extra].join(" ").toLowerCase();
  return haystack.includes(normalized);
}
export function normalizeTagName(value: string): string {
  export const trimmed = value.trim();
  if (!trimmed) return "";
  return trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
}
export function loadRuleSuggestionCounts(): Record<string, number> {
  try {
    export const raw = localStorage.getItem(RULE_SUGGESTION_KEY);
    if (!raw) return {};
    export const parsed = JSON.parse(raw);
    return typeof parsed === "object" && parsed ? parsed : {};
  } catch {
    return {};
  }
}
export function saveRuleSuggestionCounts(counts: Record<string, number>) {
  try {
    localStorage.setItem(RULE_SUGGESTION_KEY, JSON.stringify(counts));
  } catch {
    // ignore storage issues
  }
}
export function sanitizeSeedTitle(rawTitle: string): string {
  export const raw = (rawTitle || "").trim();
  if (!raw) return "";
  export const hasSeed =
    /\bseed\b/i.test(raw) ||
    /\[[^\]]*seed[^\]]*\]/i.test(raw) ||
    /image drop/i.test(raw) ||
    /backup archive/i.test(raw) ||
    /voice memo/i.test(raw);
  if (!hasSeed) return raw;
  return formatFocusItemTitle(raw);
}
export function getNoteLabel(note: {
  id?: number;
  note_id?: number | null;
  file_name?: string | null;
  fileName?: string | null;
  mime?: string | null;
  text_preview?: string | null;
  textPreview?: string | null;
  title?: string | null;
} | null): string {
  if (!note) return "";
  export const fileName = note.file_name || note.fileName || "";
  export const mime = note.mime || "";
  if (fileName) return mime ? `${fileName} (${mime})` : fileName;
  export const safeNote: DisplayNote = { ...note, note_id: note.note_id ?? undefined };
  return sanitizeSeedTitle(getDisplayTitle(safeNote));
}
export function getFileKindLabel(note: NoteItem | null): string {
  if (!note) return "";
  export const fileName = note.file_name || "";
  if (fileName.includes(".")) {
    export const ext = "." + fileName.split(".").pop();
    return ext.toLowerCase();
  }
  if (note.mime && note.mime.includes("/")) {
    return `${note.mime.split("/")[0]}/*`;
  }
  return "";
}
export function getFocusTypeLabel(note: NoteItem | null, item: PreviewItem | null): string {
  export const type = (note?.type ?? "").toLowerCase();
  if (type === "photo") return "Фото";
  if (type === "audio" || type === "voice") return "Аудио";
  if (type === "video") return "Видео";
  if (type === "document") return "Документ";
  export const ext =
    extractExtension(note?.file_name) ||
    extractExtension(note?.url) ||
    extractExtension(item?.detected_urls?.[0]);
  if (ext) return ext.replace(".", "").toUpperCase();
  return "Файл";
}
export function normalizeTagLabel(tag: string): string {
  export const trimmed = (tag || "").trim();
  if (!trimmed) return "";
  return trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
}
export function extractExtension(value: string | null | undefined): string {
  export const raw = (value ?? "").trim().toLowerCase();
  if (!raw) return "";
  export const clean = raw.split("?")[0].split("#")[0];
  export const idx = clean.lastIndexOf(".");
  if (idx <= 0 || idx === clean.length - 1) return "";
  export const ext = clean.slice(idx);
  return ext.length <= 16 ? ext : "";
}
export function extractDomain(value: string | null | undefined): string {
  export const raw = (value ?? "").trim();
  if (!raw) return "";
  if (!raw.includes("://") && !raw.includes("/")) return raw.toLowerCase();
  try {
    export const normalized = raw.includes("://") ? raw : `https://${raw}`;
    return new URL(normalized).hostname.toLowerCase();
  } catch {
    return "";
  }
}
export function formatShortDate(value: string | null | undefined): string {
  if (!value) return "";
  export const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}
export function formatPlayerTime(value: number): string {
  if (!Number.isFinite(value) || value < 0) return "0:00";
  export const total = Math.floor(value);
  export const minutes = Math.floor(total / 60);
  export const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}
export function getSourceLabel(item: PreviewItem | null, note: NoteItem | null): string {
  export const primary = (item?.primary_domain ?? "").trim();
  if (primary) return primary;
  export const url = note?.url || item?.detected_urls?.[0] || "";
  export const domain = extractDomain(url);
  if (domain) return domain;
  return "telegram";
}
export function getSuggestionTag(item: PreviewItem, note: NoteItem | null): string {
  export const tagFromItem = (item.tags_to_add ?? []).find(Boolean) ?? "";
  export const tagFromNote = note?.suggested_tag ?? "";
  export const tagFromRule = item.matched_rule?.name ?? "";
  export const resolved = normalizeTagLabel(tagFromItem || tagFromNote || tagFromRule);
  if (resolved) return resolved;
  export const ext = extractExtension(note?.file_name) || extractExtension(note?.url) || extractExtension(item.detected_urls?.[0]);
  if (ext) {
    if (IMAGE_EXTENSIONS.has(ext)) return "#photo";
    if (AUDIO_EXTENSIONS.has(ext)) return "#audio";
    if (VIDEO_EXTENSIONS.has(ext)) return "#video";
    if (DOC_EXTENSIONS.has(ext)) return "#doc";
    if (ARCHIVE_EXTENSIONS.has(ext)) return "#linkfile";
  }
  export const type = note?.type ?? "";
  if (type === "photo") return "#photo";
  if (type === "audio" || type === "voice") return "#audio";
  if (type === "video") return "#video";
  if (type === "document") return "#doc";
  if (type === "link") return "#linkfile";
  return "";
}
export function hasHardSignal(item: PreviewItem, note: NoteItem | null): boolean {
  export const fileName = note?.file_name ?? "";
  export const url = note?.url || item.detected_urls?.[0] || "";
  export const ext = extractExtension(fileName) || extractExtension(url);
  if (ext && HARD_EXTENSIONS.has(ext)) return true;
  export const mime = (note?.mime ?? "").toLowerCase();
  if (mime.startsWith("image/") || mime.startsWith("audio/") || mime.startsWith("video/") || mime === "application/pdf") {
    return true;
  }
  export const type = note?.type ?? "";
  if (["photo", "voice", "audio", "video", "document"].includes(type)) return true;
  export const domain = extractDomain(item.primary_domain || url);
  if (domain && HARD_DOMAINS.some((hard) => domain === hard || domain.endsWith(`.${hard}`))) return true;
  if (item.matched_rule?.rule_id != null) return true;
  return false;
}
export function getNoteVisual(item: PreviewItem, note: NoteItem | null) {
  export const url = note?.url || item.detected_urls?.[0] || "";
  export const fileName = note?.file_name ?? "";
  export const fileExt = extractExtension(fileName);
  export const urlExt = extractExtension(url);
  export const ext = fileExt || urlExt;
  export const mime = (note?.mime ?? "").toLowerCase();
  export const type = note?.type ?? "";
  export const hasImage =
    export type === "photo" || mime.startsWith("image/") || (fileExt && IMAGE_EXTENSIONS.has(fileExt));
  if (hasImage) {
    export const imageId = note?.id ?? item.note_id ?? null;
    return {
      kind: "image",
      icon: <ImageIcon width={18} height={18} className="text-[var(--muted)]" />,
      thumbUrl: getImageSrc(imageId),
    };
  }
  if (type === "audio" || type === "voice" || mime.startsWith("audio/") || (ext && AUDIO_EXTENSIONS.has(ext))) {
    return { kind: "audio", icon: <SpeakerLoudIcon width={18} height={18} className="text-[var(--muted)]" /> };
  }
  if (type === "video" || mime.startsWith("video/") || (ext && VIDEO_EXTENSIONS.has(ext))) {
    return { kind: "video", icon: <VideoIcon width={18} height={18} className="text-[var(--muted)]" /> };
  }
  if (ext && ARCHIVE_EXTENSIONS.has(ext)) {
    return { kind: "archive", icon: <ArchiveIcon width={18} height={18} className="text-[var(--muted)]" /> };
  }
  if (ext && DOC_EXTENSIONS.has(ext)) {
    return { kind: "doc", icon: <FileTextIcon width={18} height={18} className="text-[var(--muted)]" /> };
  }
  if (type === "link" || url) {
    return { kind: "link", icon: <Link2Icon width={18} height={18} className="text-[var(--muted)]" /> };
  }
  if (type === "text") {
    return { kind: "text", icon: <FileIcon width={18} height={18} className="text-[var(--muted)]" /> };
  }
  return { kind: "unknown", icon: <QuestionMarkCircledIcon width={18} height={18} className="text-[var(--muted)]" /> };
}
export function stripSeedPrefix(rawTitle: string): string {
  let next = (rawTitle || "").trim();
  if (!next) return "";
  next = next.replace(/^\s*\[[^\]]*seed[^\]]*\]\s*/i, "");
  next = next.replace(/^\s*seed\b[\s:.-]*/i, "");
  return next.trim();
}
export function formatFocusItemTitle(rawTitle: string): string {
  export const raw = (rawTitle || "").trim();
  if (!raw) return "";
  export const hasSeed =
    /\bseed\b/i.test(raw) ||
    /\[[^\]]*seed[^\]]*\]/i.test(raw) ||
    /image drop/i.test(raw) ||
    /backup archive/i.test(raw) ||
    /voice memo/i.test(raw);
  if (!hasSeed) return raw;
  let next = stripSeedPrefix(raw);
  if (!next) return "";
  export const colonIndex = next.lastIndexOf(":");
  if (colonIndex !== -1) {
    export const after = next.slice(colonIndex + 1).trim();
    if (after) return after;
  }
  return next.trim();
}
export function getImageSrc(noteId: number | null | undefined): string {
  if (!noteId) return "";
  return `/api/files/${noteId}/download`;
}
export function getSeedInfo(rawTitle: string): { type: string; icon: ReactNode } | null {
  export const raw = (rawTitle || "").toLowerCase();
  if (!raw) return null;
  export const hasSeed = raw.includes("[seed]") || /seed/.test(raw);
  if (!hasSeed) return null;
  if (raw.includes("image drop")) {
    return { type: "image_drop", icon: <ImageIcon width={18} height={18} className="text-[var(--muted)]" /> };
  }
  if (raw.includes("backup archive")) {
    return { type: "backup_archive", icon: <ArchiveIcon width={18} height={18} className="text-[var(--muted)]" /> };
  }
  if (raw.includes("voice memo")) {
    return { type: "voice_memo", icon: <SpeakerLoudIcon width={18} height={18} className="text-[var(--muted)]" /> };
  }
  if (raw.includes("invoice")) {
    return { type: "document", icon: <FileTextIcon width={18} height={18} className="text-[var(--muted)]" /> };
  }
  return { type: "unknown", icon: <QuestionMarkCircledIcon width={18} height={18} className="text-[var(--muted)]" /> };
}
