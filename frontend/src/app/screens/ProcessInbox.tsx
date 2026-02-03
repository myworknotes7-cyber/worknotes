import { type MouseEvent, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import AppShell from "../components/AppShell";
import ResolveModal, { ResolveChoice, ResolveRule } from "../components/ResolveModal";
import ToastUndo from "../components/ToastUndo";
import ConfirmSheet from "../components/ConfirmSheet";
import Modal from "../components/Modal";
import SideSheet from "../components/SideSheet";
import { previewAutoSort, resolveAutoSortApply, ignoreAutoSort, undoAutoSort } from "../api/inbox";
import { DomainRule, createDomainRule, listDomains, listDomainRules, updateDomainRule } from "../api/domains";
import { deleteNote, archiveNote, unarchiveNote, restoreNote, getNote, listNotes, NoteItem } from "../api/notes";
import { addTag, removeTag } from "../api/tags";
import { createFileKindRule } from "../api/fileKindRules";
import { HttpError } from "../api/http";
import {
  acceptObservedPattern,
  dismissObservedPattern,
  getObservedPatternSuggestion,
  ObservedPatternSuggestion,
  ignoreObservedPattern,
} from "../api/observedPatterns";
import {
  Archive,
  Ban,
  Check,
  CircleHelp,
  Eye,
  File,
  FileText,
  Image as ImageIcon,
  Link2,
  Music2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Tag,
  Trash2,
  Volume2,
  Video,
  X,
} from "lucide-react";
import { Button, Card, Checkbox, Input, Radio, Select, Spacer } from "../../ui/primitives";
import { EmptyState, ErrorState, LoadingCard } from "../../ui/feedback";
import { getDisplayTitle, DisplayNote } from "../../shared/lib/noteDisplay";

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

function sanitizeSeedTitle(rawTitle: string): string {
  const raw = (rawTitle || "").trim();
  if (!raw) return "";
  const hasSeed =
    /\bseed\b/i.test(raw) ||
    /\[[^\]]*seed[^\]]*\]/i.test(raw) ||
    /image drop/i.test(raw) ||
    /backup archive/i.test(raw) ||
    /voice memo/i.test(raw);
  if (!hasSeed) return raw;
  return formatFocusItemTitle(raw);
}

function getNoteLabel(note: {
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
  const fileName = note.file_name || note.fileName || "";
  const mime = note.mime || "";
  if (fileName) return mime ? `${fileName} (${mime})` : fileName;
  const safeNote: DisplayNote = { ...note, note_id: note.note_id ?? undefined };
  return sanitizeSeedTitle(getDisplayTitle(safeNote));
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

function getFocusTypeLabel(note: NoteItem | null, item: PreviewItem | null): string {
  const type = (note?.type ?? "").toLowerCase();
  if (type === "photo") return "Фото";
  if (type === "audio" || type === "voice") return "Аудио";
  if (type === "video") return "Видео";
  if (type === "document") return "Документ";
  const ext =
    extractExtension(note?.file_name) ||
    extractExtension(note?.url) ||
    extractExtension(item?.detected_urls?.[0]);
  if (ext) return ext.replace(".", "").toUpperCase();
  return "Файл";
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
function formatPlayerTime(value: number): string {
  if (!Number.isFinite(value) || value < 0) return "0:00";
  const total = Math.floor(value);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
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
  const fileExt = extractExtension(fileName);
  const urlExt = extractExtension(url);
  const ext = fileExt || urlExt;
  const mime = (note?.mime ?? "").toLowerCase();
  const type = note?.type ?? "";
  const hasImage =
    type === "photo" || mime.startsWith("image/") || (fileExt && IMAGE_EXTENSIONS.has(fileExt));
  if (hasImage) {
    const imageId = note?.id ?? item.note_id ?? null;
    return {
      kind: "image",
      icon: <ImageIcon size={18} strokeWidth={1.5} className="text-[var(--muted)]" />,
      thumbUrl: getImageSrc(imageId),
    };
  }
  if (type === "audio" || type === "voice" || mime.startsWith("audio/") || (ext && AUDIO_EXTENSIONS.has(ext))) {
    return { kind: "audio", icon: <Music2 size={18} strokeWidth={1.5} className="text-[var(--muted)]" /> };
  }
  if (type === "video" || mime.startsWith("video/") || (ext && VIDEO_EXTENSIONS.has(ext))) {
    return { kind: "video", icon: <Video size={18} strokeWidth={1.5} className="text-[var(--muted)]" /> };
  }
  if (ext && ARCHIVE_EXTENSIONS.has(ext)) {
    return { kind: "archive", icon: <Archive size={18} strokeWidth={1.5} className="text-[var(--muted)]" /> };
  }
  if (ext && DOC_EXTENSIONS.has(ext)) {
    return { kind: "doc", icon: <FileText size={18} strokeWidth={1.5} className="text-[var(--muted)]" /> };
  }
  if (type === "link" || url) {
    return { kind: "link", icon: <Link2 size={18} strokeWidth={1.5} className="text-[var(--muted)]" /> };
  }
  if (type === "text") {
    return { kind: "text", icon: <File size={18} strokeWidth={1.5} className="text-[var(--muted)]" /> };
  }
  return { kind: "unknown", icon: <CircleHelp size={18} strokeWidth={1.5} className="text-[var(--muted)]" /> };
}

function stripSeedPrefix(rawTitle: string): string {
  let next = (rawTitle || "").trim();
  if (!next) return "";
  next = next.replace(/^\s*\[[^\]]*seed[^\]]*\]\s*/i, "");
  next = next.replace(/^\s*seed\b[\s:.-]*/i, "");
  return next.trim();
}

function formatFocusItemTitle(rawTitle: string): string {
  const raw = (rawTitle || "").trim();
  if (!raw) return "";
  const hasSeed =
    /\bseed\b/i.test(raw) ||
    /\[[^\]]*seed[^\]]*\]/i.test(raw) ||
    /image drop/i.test(raw) ||
    /backup archive/i.test(raw) ||
    /voice memo/i.test(raw);
  if (!hasSeed) return raw;
  let next = stripSeedPrefix(raw);
  if (!next) return "";
  const colonIndex = next.lastIndexOf(":");
  if (colonIndex !== -1) {
    const after = next.slice(colonIndex + 1).trim();
    if (after) return after;
  }
  return next.trim();
}

function getImageSrc(noteId: number | null | undefined): string {
  if (!noteId) return "";
  return `/api/files/${noteId}/download`;
}

function getSeedInfo(rawTitle: string): { type: string; icon: ReactNode } | null {
  const raw = (rawTitle || "").toLowerCase();
  if (!raw) return null;
  const hasSeed = raw.includes("[seed]") || /seed/.test(raw);
  if (!hasSeed) return null;
  if (raw.includes("image drop")) {
    return { type: "image_drop", icon: <ImageIcon size={18} strokeWidth={1.5} className="text-[var(--muted)]" /> };
  }
  if (raw.includes("backup archive")) {
    return { type: "backup_archive", icon: <Archive size={18} strokeWidth={1.5} className="text-[var(--muted)]" /> };
  }
  if (raw.includes("voice memo")) {
    return { type: "voice_memo", icon: <Music2 size={18} strokeWidth={1.5} className="text-[var(--muted)]" /> };
  }
  if (raw.includes("invoice")) {
    return { type: "document", icon: <FileText size={18} strokeWidth={1.5} className="text-[var(--muted)]" /> };
  }
  return { type: "unknown", icon: <CircleHelp size={18} strokeWidth={1.5} className="text-[var(--muted)]" /> };
}

function AudioPlayer(props: {
  src: string;
  hasPrev?: boolean;
  hasNext?: boolean;
  onPrev?: () => void;
  onNext?: () => void;
  autoPlay?: boolean;
  onLoadStart?: () => void;
  onCanPlay?: () => void;
  onError?: () => void;
}) {
  const { src, hasPrev, hasNext, onPrev, onNext, autoPlay, onLoadStart, onCanPlay, onError } = props;
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [current, setCurrent] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.pause();
    setPlaying(false);
    setCurrent(0);
    setDuration(0);
  }, [src]);

  useEffect(() => {
    if (!autoPlay) return;
    const audio = audioRef.current;
    if (!audio) return;
    const play = async () => {
      try {
        await audio.play();
        setPlaying(true);
      } catch {
        setPlaying(false);
      }
    };
    void play();
  }, [autoPlay, src]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    function handleTime() {
      setCurrent(audio.currentTime || 0);
    }
    function handleMeta() {
      setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
    }
    function handleEnded() {
      setPlaying(false);
    }
    function handleVolume() {
      setVolume(audio.volume);
      setMuted(audio.muted);
    }
    audio.addEventListener("timeupdate", handleTime);
    audio.addEventListener("loadedmetadata", handleMeta);
    audio.addEventListener("ended", handleEnded);
    audio.addEventListener("volumechange", handleVolume);
    return () => {
      audio.removeEventListener("timeupdate", handleTime);
      audio.removeEventListener("loadedmetadata", handleMeta);
      audio.removeEventListener("ended", handleEnded);
      audio.removeEventListener("volumechange", handleVolume);
    };
  }, []);

  async function togglePlay() {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      try {
        await audio.play();
        setPlaying(true);
      } catch {
        setPlaying(false);
      }
    } else {
      audio.pause();
      setPlaying(false);
    }
  }

  function updateSeek(next: number) {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(next)) return;
    audio.currentTime = next;
    setCurrent(next);
  }

  function updateVolume(next: number) {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(next)) return;
    audio.volume = Math.min(1, Math.max(0, next));
    if (audio.volume == 0) audio.muted = true;
    else audio.muted = false;
  }

  function toggleMute() {
    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = !audio.muted;
    setMuted(audio.muted);
  }

  return (
    <div className="flex flex-nowrap items-center gap-1 rounded-[12px] border border-[var(--glass-border)] bg-[var(--surface2)] px-2 py-1 w-full max-w-full">
      <button
        type="button"
        className="h-6 w-6 shrink-0 rounded-full bg-[var(--surface)] border border-[var(--glass-border)] flex items-center justify-center"
        onClick={hasPrev ? onPrev : undefined}
        disabled={!hasPrev}
        aria-label="?????????? ????"
      >
        <SkipBack size={13} strokeWidth={1.7} className="text-[var(--text)]" />
      </button>
      <button
        type="button"
        className="h-7 w-7 shrink-0 rounded-full bg-[var(--surface)] border border-[var(--glass-border)] flex items-center justify-center"
        onClick={togglePlay}
        aria-label={playing ? "?????" : "???????"}
      >
        {playing ? <Pause size={15} strokeWidth={1.7} /> : <Play size={15} strokeWidth={1.7} />}
      </button>
      <div className={`flex items-center gap-0.5 shrink-0 ${playing ? "" : "opacity-40"}`} aria-hidden="true">
        <span className={`h-1.5 w-0.5 rounded-full bg-[var(--muted)] ${playing ? "animate-pulse" : ""}`} style={{ animationDelay: "0ms" }} />
        <span className={`h-2.5 w-0.5 rounded-full bg-[var(--muted)] ${playing ? "animate-pulse" : ""}`} style={{ animationDelay: "120ms" }} />
        <span className={`h-1.5 w-0.5 rounded-full bg-[var(--muted)] ${playing ? "animate-pulse" : ""}`} style={{ animationDelay: "240ms" }} />
      </div>
      <div className="text-[10px] tabular-nums min-w-[44px] shrink-0 whitespace-nowrap">
        -{formatPlayerTime(Math.max(0, duration - current))}
      </div>
      <input
        type="range"
        min={0}
        max={Math.max(0.1, duration || 0)}
        step={0.1}
        value={Math.min(current, duration || 0)}
        onChange={(e) => updateSeek(Number(e.target.value))}
        className="flex-1 min-w-[64px] accent-[var(--accent)]"
        aria-label="????????"
      />
      <button
        type="button"
        className={`h-6 w-6 shrink-0 rounded-full bg-[var(--surface)] border border-[var(--glass-border)] flex items-center justify-center ${muted ? "opacity-60" : ""}`}
        onClick={toggleMute}
        aria-label={muted ? "???????? ????" : "????????? ????"}
      >
        <Volume2 size={13} strokeWidth={1.7} />
      </button>
      <input
        type="range"
        min={0}
        max={1}
        step={0.01}
        value={muted ? 0 : volume}
        onChange={(e) => updateVolume(Number(e.target.value))}
        className="w-12 min-w-[36px] accent-[var(--accent)]"
        aria-label="?????????"
      />
      <button
        type="button"
        className="h-6 w-6 shrink-0 rounded-full bg-[var(--surface)] border border-[var(--glass-border)] flex items-center justify-center"
        onClick={hasNext ? onNext : undefined}
        disabled={!hasNext}
        aria-label="????????? ????"
      >
        <SkipForward size={13} strokeWidth={1.7} className="text-[var(--text)]" />
      </button>
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onLoadStart={onLoadStart}
        onCanPlay={onCanPlay}
        onError={onError}
      />
    </div>
  );
}

function ImageViewer(props: {
  src: string;
  testId?: string;
  onOpen?: () => void;
  showLink?: boolean;
  linkLabel?: string;
  heightClass?: string;
}) {
  const { src, testId, onOpen, showLink, linkLabel, heightClass } = props;
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");

  useEffect(() => {
    if (!src) {
      setStatus("error");
      return;
    }
    setStatus("loading");
  }, [src]);

  return (
    <div data-testid={testId}>
      {status === "loading" ? <div className="small muted mb-2">{"???????? ???????????..."}</div> : null}
      {status === "error" ? (
        <div className="small text-[var(--danger)] mb-2">{"?? ??????? ????????? ???????????."}</div>
      ) : null}
      {src ? (
      {src ? (
        onOpen ? (
          <button
            type="button"
            className="block w-full"
            onClick={onOpen}
            aria-label="??????? ???????????"
          >
            <img
              src={src}
              alt=""
              className={`w-full ${heightClass || "max-h-[320px]"} object-contain rounded border border-[var(--border)] bg-[var(--surface)]`}
              onLoad={() => setStatus("ready")}
              onError={() => setStatus("error")}
            />
          </button>
        ) : (
          <div className="w-full">
            <img
              src={src}
              alt=""
              className={`w-full ${heightClass || "max-h-[320px]"} object-contain rounded border border-[var(--border)] bg-[var(--surface)]`}
              onLoad={() => setStatus("ready")}
              onError={() => setStatus("error")}
            />
          </div>
        )
      ) : null}
      ) : null}
      {showLink && src ? (
        <div className="row mt-2">
          <a href={src} target="_blank" rel="noreferrer" className="small muted underline">
            {linkLabel || "???????/???????"}
          </a>
        </div>
      ) : null}
    </div>
  );
}

function FileVisual(props: {
  visual: { kind: string; icon: ReactNode; thumbUrl?: string };
  size: number;
  showThumb?: boolean;
  iconTestId?: string;
  thumbTestId?: string;
}) {
  const { visual, size, showThumb, iconTestId = "file-icon", thumbTestId = "file-thumb" } = props;
  const sizeClass =
    size >= 56
      ? "h-14 w-14"
      : size >= 36
        ? "h-9 w-9"
        : size >= 32
          ? "h-8 w-8"
          : "h-7 w-7";
  if (showThumb && visual.kind === "image" && visual.thumbUrl) {
    return (
      <div className={`fileThumb ${sizeClass}`} data-testid={thumbTestId}>
        <img src={visual.thumbUrl} alt="" className="h-full w-full object-cover" />
      </div>
    );
  }
  return (
    <div className={`fileIcon ${sizeClass}`} data-testid={iconTestId}>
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
  const [hasMorePreview, setHasMorePreview] = useState(true);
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
  const [focusNote, setFocusNote] = useState<NoteItem | null>(null);
  const [focusBusy, setFocusBusy] = useState(false);
  const [focusPendingAction, setFocusPendingAction] = useState<{ type: string; ids: number[] } | null>(null);
  const [focusPressedAction, setFocusPressedAction] = useState<string | null>(null);
  const [focusPulseIds, setFocusPulseIds] = useState<Record<number, true>>({});
  const [focusShakeIds, setFocusShakeIds] = useState<Record<number, true>>({});
  const [focusAudioStatus, setFocusAudioStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [focusAudioError, setFocusAudioError] = useState<string | null>(null);
  const [focusAudioStatusMulti, setFocusAudioStatusMulti] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [focusAudioErrorMulti, setFocusAudioErrorMulti] = useState<string | null>(null);
  const [focusAudioIndex, setFocusAudioIndex] = useState(0);
  const [focusInlineAudioId, setFocusInlineAudioId] = useState<number | null>(null);
  const [focusInlineImageId, setFocusInlineImageId] = useState<number | null>(null);
  const [imageModal, setImageModal] = useState<{ open: boolean; src: string; title: string }>({
    open: false,
    src: "",
    title: "",
  });
  const [inboxItems, setInboxItems] = useState<NoteItem[]>([]);
  const [resumeFocus, setResumeFocus] = useState<{ ids: number[]; index: number } | null>(null);
  const [focusSelectionMode, setFocusSelectionMode] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<ConfirmState>({ open: false, noteIds: [] });
  const [confirmArchive, setConfirmArchive] = useState<ConfirmState>({ open: false, noteIds: [] });
  const [confirmIgnore, setConfirmIgnore] = useState<ConfirmState>({ open: false, noteIds: [] });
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
  const [inboxTotal, setInboxTotal] = useState<number | null>(null);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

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

  function mergePreviewItems(prev: PreviewItem[], next: PreviewItem[]): PreviewItem[] {
    if (!prev.length) return next.slice();
    if (!next.length) return prev.slice();
    const merged = prev.slice();
    const indexById = new Map<number, number>();
    prev.forEach((item, idx) => {
      if (item.note_id != null) indexById.set(item.note_id, idx);
    });
    for (const item of next) {
      const id = item.note_id;
      if (id != null && indexById.has(id)) {
        merged[indexById.get(id)!] = item;
      } else {
        merged.push(item);
        if (id != null) indexById.set(id, merged.length - 1);
      }
    }
    return merged;
  }

  async function loadPreview(options?: { limit?: number; offset?: number; append?: boolean }) {
    if (!props.token) return [] as PreviewItem[];
    setLoading(true);
    setError(null);
    try {
      const limit = options?.limit ?? Math.max(previewItems.length, PREVIEW_PAGE_SIZE);
      const offset = options?.offset ?? 0;
      const append = options?.append ?? false;
      const [res, suggestion] = await Promise.all([
        previewAutoSort(props.token, { include_tagged: false, include_ignored: showIgnored, limit, offset }),
        getObservedPatternSuggestion(props.token).catch(() => null),
      ]);
      const items = (res?.items ?? []) as PreviewItem[];
      let mergedItems = items;
      setPreviewItems((prev) => {
        mergedItems = append ? mergePreviewItems(prev, items) : items;
        return mergedItems;
      });
      setHasMorePreview(items.length >= limit && mergedItems.length < PREVIEW_MAX_LIMIT);
      setObservedSuggestion(suggestion);

      try {
        const inboxRes = await listNotes({ status: "inbox", page: 1, page_size: 200 }, props.token);
        setInboxItems(inboxRes.items ?? []);
        setInboxTotal(typeof inboxRes.total === "number" ? inboxRes.total : null);
      } catch {
        setInboxItems([]);
        setInboxTotal(null);
      }

      const allowed = new Set(
        mergedItems.filter(isManualCandidate).map((item) => item.note_id).filter((id): id is number => Boolean(id))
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
      return mergedItems;
    } catch (e: any) {
      setError(e?.message ?? "???? АудиоАудио???? АудиоАудиоАудио??? АудиоАудио?? АудиоАудио????");
      return [] as PreviewItem[];
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setHasMorePreview(true);
    void loadPreview({ limit: PREVIEW_PAGE_SIZE, offset: 0, append: false });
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
      if (e instanceof HttpError && e.status === 409) {
        if (
          e.detail === "RULE_EXISTS" ||
          e.detail === "RULE_DUPLICATE" ||
          e.detail?.startsWith("RULE_CONFLICT")
        ) {
          const msg = "Похожее правило уже существует.";
          showToast(msg);
          setCreateRuleError(msg);
          return;
        }
        return;
      }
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
      const message = ignored ? "Игнор включен" : "Игнор снят";
      showToast(message, async () => {
        await ignoreAutoSort(props.token, { note_id: noteId, ignored: !ignored });
        await loadPreview();
        showToast("Игнор отменен.");
      });
      return true;
    } catch (e: any) {
      showToast(formatErrorMessage(e, "Не удалось применить игнор"));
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
  const filterKey = `${search}|${showIgnored}|${sortMode}`;
  const prevFilterKey = useRef(filterKey);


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
  const mode: "queue" | "focus" = focusOpen ? "focus" : "queue";
  const allVisibleSelected = filteredItems.length > 0 && selectedIds.length === filteredItems.length;
  const focusEnabled = selectedIds.length >= 1;
  const focusActionLabel = selectedIds.length > 1 ? "Разобрать выбранные" : "Разобрать вручную";
  const rowHeight = mode === "focus" ? 56 : 150;

  useEffect(() => {
    if (!Object.keys(selected).length) return;
    const ids = new Set(
      previewItems
        .map((item) => item.note_id)
        .filter((id): id is number => typeof id === "number")
    );
    setSelected((prev) => {
      const next: Record<number, true> = {};
      for (const key of Object.keys(prev)) {
        const id = parseInt(key, 10);
        if (Number.isFinite(id) && ids.has(id)) next[id] = true;
      }
      return Object.keys(next).length === Object.keys(prev).length ? prev : next;
    });
  }, [previewItems, selected]);

  useEffect(() => {
    if (focusOpen) return;
    if (prevFilterKey.current !== filterKey && selectedIds.length) {
      clearSelection();
    }
    prevFilterKey.current = filterKey;
  }, [filterKey, focusOpen, selectedIds.length]);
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

  useEffect(() => {
    setFocusInlineAudioId(null);
  }, [focusIds.join(",")]);

  const syncFocusSelection = useCallback(
    (nextSelectedIds: number[]) => {
      if (!focusOpen || !focusSelectionMode) return;
      const selectedSet = new Set(nextSelectedIds);
      const currentId = focusIds[focusIndex] ?? 0;
      const kept = focusIds.filter((id) => selectedSet.has(id));
      const added = nextSelectedIds.filter((id) => !kept.includes(id));
      const nextIds = [...kept, ...added];
      if (!nextIds.length) {
        closeFocus();
        return;
      }
      let nextIndex = 0;
      if (currentId && nextIds.includes(currentId)) {
        nextIndex = nextIds.indexOf(currentId);
      }
      if (nextIds.length === 1) nextIndex = 0;
      const same =
        nextIds.length === focusIds.length && nextIds.every((id, index) => id === focusIds[index]);
      if (!same) setFocusIds(nextIds);
      if (nextIndex !== focusIndex) setFocusIndex(nextIndex);
    },
    [closeFocus, focusIds, focusIndex, focusOpen, focusSelectionMode]
  );

  useEffect(() => {
    syncFocusSelection(selectedIds);
  }, [selectedIds, syncFocusSelection]);

  useEffect(() => {
    if (!hasMorePreview || loadMoreBusy || loading) return;
    const el = loadMoreRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !loadMoreBusy) {
          void loadMorePreview();
        }
      },
      { rootMargin: "240px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMorePreview, loadMoreBusy, loading, previewItems.length]);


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
  }, [grouped.length, previewItems.length, search, hasSelection]);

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
        if (focusMulti) {
          triggerFocusPress("bulk-resolve");
          focusResolveBulk();
        } else {
          triggerFocusPress("resolve");
          focusResolve();
        }
        return;
      }
      if (key.toLowerCase() === "a") {
        event.preventDefault();
        if (focusMulti) {
          triggerFocusPress("bulk-archive");
          applyFocusBulkArchive();
        } else {
          triggerFocusPress("archive");
          focusArchive();
        }
        return;
      }
      if (key.toLowerCase() === "t") {
        event.preventDefault();
        if (focusMulti) {
          triggerFocusPress("bulk-tag");
          setTagModal({ open: true, noteIds: focusIds });
        } else {
          triggerFocusPress("tag");
          focusTag();
        }
        return;
      }
      if (key.toLowerCase() === "i") {
        event.preventDefault();
        if (focusMulti) {
          triggerFocusPress("bulk-ignore");
          setConfirmIgnore({ open: true, noteIds: focusIds });
        } else {
          triggerFocusPress("ignore");
          void focusIgnore();
        }
        return;
      }
      if (key.toLowerCase() === "d") {
        event.preventDefault();
        if (focusMulti) {
          triggerFocusPress("bulk-delete");
          setConfirmDelete({ open: true, noteIds: focusIds });
        } else {
          triggerFocusPress("delete");
          focusDelete();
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
    focusIds,
    focusMulti,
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
  const focusVisual = useMemo(() => {
    if (!focusId) return null;
    const note = focusNote || noteById.get(focusId) || null;
    return focusItem ? getNoteVisual(focusItem, note) : { kind: "text", icon: <File size={18} strokeWidth={1.5} className="text-[var(--muted)]" /> };
  }, [focusId, focusItem, focusNote, noteById]);

  const focusDisplayNote = focusSingle ? focusNote || noteById.get(focusId) || null : null;
  const focusDisplayItem = focusSingle ? focusItem : null;
  const focusRawTitle = focusSingle
    ? getDisplayTitle(focusDisplayNote) || focusItem?.reason || ""
    : "";
  const focusDisplayTitle = focusSingle
    ? focusDisplayNote?.file_name ||
      formatFocusItemTitle(focusRawTitle) ||
      getNoteLabel({ ...(focusItem ?? {}), ...(focusDisplayNote ?? {}), id: focusId })
    : "";
  const focusDisplayType = focusSingle ? getFocusTypeLabel(focusDisplayNote, focusDisplayItem) : "";
  const focusDisplaySource = focusSingle ? getSourceLabel(focusDisplayItem, focusDisplayNote) : "";
  const focusDisplayPreview = focusSingle ? stripSeedPrefix(focusDisplayNote?.text_preview || "") : "";
  const focusSubtitle = focusDisplayPreview || "Выберите, что сделать с файлом";
  const focusAudioEligible = focusSingle && focusVisual?.kind === "audio" && !!focusId;
  const focusAudioSrc = focusAudioEligible ? `/api/files/${focusId}/download` : "";
  const focusImageEligible = focusSingle && focusVisual?.kind === "image" && !!focusId;
  const focusImageSrc = focusImageEligible ? getImageSrc(focusId) : "";

  const focusDisplayItems = useMemo(() => {
    if (!focusMulti) return [];
    return focusIds
      .map((id) => {
        const item = previewItems.find((entry) => entry.note_id === id) ?? null;
        const note = noteById.get(id) ?? null;
        const rawTitle = getDisplayTitle(note) || item?.reason || "";
        const title =
          note?.file_name ||
          formatFocusItemTitle(rawTitle) ||
          getNoteLabel({ ...(item ?? {}), ...(note ?? {}), id });
        const metaSource = getSourceLabel(item, note);
        const metaTime = formatShortDate(note?.created_at ?? "");
        const meta = [metaSource, metaTime].filter(Boolean).join(" · ");
        const visual = item ? getNoteVisual(item, note) : { kind: "text", icon: <File size={18} strokeWidth={1.5} className="text-[var(--muted)]" /> };
        return { id, title, meta, visual };
      })
      .filter((entry) => entry.id);
  }, [focusIds, focusMulti, noteById, previewItems]);
  const focusAudioIds = useMemo(() => {
    if (!focusMulti) return [];
    return focusIds.filter((id) => {
      const item = previewItems.find((entry) => entry.note_id === id) ?? null;
      const note = noteById.get(id) ?? null;
      if (!item && !note) return false;
      const visual = getNoteVisual((item ?? {}) as PreviewItem, note);
      return visual.kind === "audio";
    });
  }, [focusIds, focusMulti, noteById, previewItems]);
  const focusAudioCurrentId = focusAudioIds[focusAudioIndex] ?? 0;
  const focusAudioMultiSrc = focusAudioCurrentId ? `/api/files/${focusAudioCurrentId}/download` : "";

  const focusAggregate = useMemo(() => {
    if (!focusMulti) return { types: [] as Array<{ label: string; count: number }>, sources: [] as Array<{ label: string; count: number }> };
    const typeCounts = new Map<string, number>();
    const sourceCounts = new Map<string, number>();
    for (const id of focusIds) {
      const item = previewItems.find((entry) => entry.note_id === id) ?? null;
      const note = noteById.get(id) ?? null;
      const typeLabel = getFocusTypeLabel(note, item);
      const sourceLabel = getSourceLabel(item, note);
      typeCounts.set(typeLabel, (typeCounts.get(typeLabel) ?? 0) + 1);
      sourceCounts.set(sourceLabel, (sourceCounts.get(sourceLabel) ?? 0) + 1);
    }
    const types = Array.from(typeCounts.entries())
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count);
    const sources = Array.from(sourceCounts.entries())
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count);
    return { types, sources };
  }, [focusIds, focusMulti, noteById, previewItems]);

  function setSelectedFor(noteId: number, checked: boolean) {
    setSelected((prev) => {
      const next = { ...prev };
      if (checked) next[noteId] = true;
      else delete next[noteId];
      syncFocusSelection(
        Object.keys(next)
          .map((x) => parseInt(x, 10))
          .filter((n) => Number.isFinite(n))
      );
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
    if (loadMoreBusy || !hasMorePreview) return;
    if (previewItems.length >= PREVIEW_MAX_LIMIT) return;
    setLoadMoreBusy(true);
    try {
      const prevCount = previewItems.length;
      const merged = await loadPreview({ limit: PREVIEW_PAGE_STEP, offset: prevCount, append: true });
      if (merged.length <= prevCount) {
        const nextLimit = Math.min(prevCount + PREVIEW_PAGE_STEP, PREVIEW_MAX_LIMIT);
        await loadPreview({ limit: nextLimit, offset: 0, append: false });
      }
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
        async (id) => {
          await ignoreAutoSort(props.token, { note_id: id, ignored: true });
        },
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
          showToast("Не удалось, попробуйте ещё раз.");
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
          showToast("Не удалось, попробуйте ещё раз.");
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
      clearSelection();
      closeFocus();
    }
  }

  async function confirmIgnoreApply() {
    if (!confirmIgnore.noteIds.length) return;
    const ids = [...confirmIgnore.noteIds];
    setConfirmIgnore({ open: false, noteIds: [] });
    setPendingFocusAction("bulk-ignore", ids);
    const result = await applyBulkIgnore(ids);
    clearPendingFocusAction();
    if (!result) return;
    if (result.failed.length) {
      triggerFocusShake(result.failed.map((entry) => entry.id));
      showToast("Не удалось, попробуйте ещё раз.");
    }
    clearSelection();
    closeFocus();
  }

  async function applyBulkDelete(noteIds: number[]) {
    if (!props.token || actionBusy || !noteIds.length) return;
    const inFocus = focusIds.length > 0;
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

      if (result.failed.length) {
        setBulkReport({ title: "Ошибки при удалении", failed: result.failed });
        if (!inFocus) {
          setSelected(
            result.failed.reduce<Record<number, true>>((acc, entry) => {
              acc[entry.id] = true;
              return acc;
            }, {})
          );
          setSelectionBarHidden(false);
        }
        if (focusIds.length) {
          triggerFocusShake(result.failed.map((entry) => entry.id));
          showToast("Не удалось, попробуйте ещё раз.");
        }
      } else {
        setBulkReport(null);
        clearSelection();
      }
      if (inFocus) {
        clearSelection();
        closeFocus();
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
    const inFocus = focusIds.length > 0;
    if (isSystemTag(normalized)) {
      showToast("Системные типы нельзя назначать вручную.");
      return;
    }
    setActionBusy(true);
    try {
      const targets = [...noteIds];
      const result = await runBulkOperation(
        targets,
        async (id) => {
          await addTag(props.token, id, normalized);
        },
        "Не удалось добавить тег"
      );
      setTagValue("");
      setTagModal({ open: false, noteIds: [] });

      if (focusIds.length && result.succeeded.length) {
        triggerFocusPulse(result.succeeded);
      }

      if (result.failed.length) {
        setBulkReport({ title: "Ошибки при добавлении тега", failed: result.failed });
        if (!inFocus) {
          setSelected(
            result.failed.reduce<Record<number, true>>((acc, entry) => {
              acc[entry.id] = true;
              return acc;
            }, {})
          );
          setSelectionBarHidden(false);
        }
        if (focusIds.length) {
          triggerFocusShake(result.failed.map((entry) => entry.id));
          showToast("Не удалось, попробуйте ещё раз.");
        }
      } else {
        setBulkReport(null);
        clearSelection();
      }
      if (inFocus) {
        clearSelection();
        closeFocus();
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

  function openFocusIds(ids: number[], startId?: number, fromSelection = false) {
    if (!ids.length) return;
    const index = startId ? Math.max(0, ids.indexOf(startId)) : 0;
    setFocusIds(ids);
    setFocusIndex(index >= 0 ? index : 0);
    setFocusSelectionMode(fromSelection);
  }

  function openFocus(item: PreviewItem) {
    const noteId = item.note_id ?? 0;
    if (!noteId) return;
    const useSelection = selectedIds.length > 0 && selectedIds.includes(noteId);
    const ids = useSelection ? selectedIds : [noteId];
    openFocusIds(ids, noteId, useSelection);
  }

  function closeFocus() {
    if (focusSelectionMode) {
      clearSelection();
    }
    setFocusIds([]);
    setFocusIndex(0);
    setFocusNote(null);
    setFocusBusy(false);
    setFocusPendingAction(null);
    setFocusPressedAction(null);
    setFocusPulseIds({});
    setFocusShakeIds({});
    setRemovingIds({});
    setFocusSelectionMode(false);
  }

  function openImageModal(src: string, title?: string) {
    if (!src) return;
    setImageModal({ open: true, src, title: title || "" });
  }

  function closeImageModal() {
    setImageModal({ open: false, src: "", title: "" });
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
        setFocusNote(null);
        setFocusBusy(false);
        return [];
      }
      const currentIndex = prev.indexOf(currentId);
      if (removeSet.has(currentId)) {
        setFocusIndex(Math.min(currentIndex, nextIds.length - 1));
      } else {
        const removedBefore = prev.slice(0, currentIndex).filter((id) => removeSet.has(id)).length;
        setFocusIndex(Math.max(0, currentIndex - removedBefore));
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
    if (!focusId || !focusSingle) {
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
  }, [focusId, focusSingle, props.token]);

  useEffect(() => {
    setFocusAudioStatus("idle");
    setFocusAudioError(null);
  }, [focusId, focusAudioEligible]);

  useEffect(() => {
    setFocusAudioStatusMulti("idle");
    setFocusAudioErrorMulti(null);
    setFocusAudioIndex(0);
  }, [focusMulti, focusAudioIds.join(",")]);

  useEffect(() => {
    setFocusInlineImageId(null);
  }, [focusIds.join(","), focusMulti]);

  useEffect(() => {
    setImageModal({ open: false, src: "", title: "" });
  }, [focusId, focusMulti]);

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
    clearSelection();
    closeFocus();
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
    clearSelection();
    closeFocus();
  }


  return (
    <AppShell
      title="Ручная очередь"
      back
      backFallback="/"
    >
      <div className="col" data-testid="manual-queue">
        {observedSuggestion ? (
          <Card className="p-3" data-testid="observed-pattern-banner">
            <div className="font-semibold">
              Вы {observedSuggestion.count} раз перемещали файлы {observedSuggestion.file_kind} в "{observedSuggestion.target.title}".
            </div>
            <div className="row gap-2.5 mt-2.5">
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
        <div className="row gap-2.5 items-center">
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
          <div className="col gap-4">
            <div>
              <div className="text-xs uppercase tracking-widest text-[var(--muted2)]">Показ</div>
              <label className="mt-2 flex items-center gap-2 text-sm text-[var(--text)]">
                <Checkbox
                  checked={draftShowIgnored}
                  onChange={(e) => setDraftShowIgnored(e.target.checked)}
                />
                Показывать игнор
              </label>
            </div>

            <div>
              <div className="text-xs uppercase tracking-widest text-[var(--muted2)]">Сортировка</div>
              <div className="mt-2 flex flex-col gap-2">
                {SORT_OPTIONS.map((opt) => (
                  <label key={opt.value} className="flex items-center gap-2 text-sm text-[var(--text)]">
                    <Radio
                      name="process-sort"
                      value={opt.value}
                      checked={draftSortMode === opt.value}
                      onChange={() => setDraftSortMode(opt.value)}
                    />
                    {opt.label}
                  </label>
                ))}
              </div>
            </div>

            <div className="row gap-2.5 mt-2">
              <Button variant="secondary" onClick={resetProcessFilters}>
                Сбросить всё
              </Button>
              <Button onClick={applyProcessFilters}>
                Применить
              </Button>
            </div>
          </div>
        </SideSheet>

        <div className="relative">
          {!selectionBarHidden && hasSelection ? (
            <div className="selectionOverlay" data-testid="selection-toolbar">
              <Card className="selectionCard">
                <div className="selectionActions" data-testid="selection-actionbar">
                    <div data-testid="selection-count" className="flex items-center gap-2">
                      Выбрано:
                      <span className="pillAccent">{selectedIds.length}</span>
                    </div>
                    {actionBusy ? <div className="small muted">Обрабатывается...</div> : null}
                    <Button
                      data-testid="action-selectall"
                      variant="ghost"
                      title={allVisibleSelected ? "Снять выделение" : "Выбрать все"}
                      onClick={allVisibleSelected ? clearSelection : selectAllVisible}
                      disabled={actionBusy || !filteredItems.length}
                      aria-label={allVisibleSelected ? "Снять выделение" : "Выбрать все"}
                    >
                      <Check size={14} strokeWidth={1.5} className="text-current" />
                    </Button>
                    <Button
                      data-testid="action-clear-selection"
                      variant="ghost"
                      title="Снять выделение"
                      onClick={clearSelection}
                      disabled={actionBusy}
                      aria-label="Снять выделение"
                    >
                      <X size={14} strokeWidth={1.5} className="text-current" />
                    </Button>
                    <Button
                      data-testid="selection-tag"
                      variant="ghost"
                      title="Тег"
                      onClick={() => setTagModal({ open: true, noteIds: selectedIds })}
                      disabled={actionBusy}
                      aria-label="Тег"
                    >
                      <Tag size={14} strokeWidth={1.5} className="text-current" />
                    </Button>
                    <Button
                      data-testid="action-focus"
                      variant="primary"
                      title={focusActionLabel}
                      onClick={() => openFocusIds(selectedIds, undefined, true)}
                      disabled={actionBusy || !focusEnabled}
                      aria-label={focusActionLabel}
                    >
                      <Eye size={14} strokeWidth={1.5} className="text-current" />
                    </Button>
                    <Button
                      data-testid="selection-archive"
                      variant="ghost"
                      title="Архив"
                      onClick={() => openArchiveConfirm(selectedIds)}
                      disabled={actionBusy}
                      aria-label="Архив"
                    >
                      <Archive size={14} strokeWidth={1.5} className="text-current" />
                    </Button>
                    <Button
                      data-testid="selection-ignore"
                      variant="ghost"
                      title="Игнор"
                      onClick={() => void applyBulkIgnore(selectedIds)}
                      disabled={actionBusy}
                      aria-label="Игнор"
                    >
                      <Ban size={14} strokeWidth={1.5} className="text-current" />
                    </Button>
                    <Button
                      data-testid="selection-delete"
                      variant="ghost"
                      title="Удалить"
                      onClick={() => setConfirmDelete({ open: true, noteIds: selectedIds })}
                      disabled={actionBusy}
                      aria-label="Удалить"
                    >
                      <Trash2 size={14} strokeWidth={1.5} className="text-current" />
                    </Button>
                  </div>
              </Card>
            </div>
          ) : null}

          <div className={hasSelection ? "selectionSpacer" : undefined}>
          {resolveReport ? (
            <Card className="p-3 mt-2.5" data-testid="resolve-report">
              <div className="font-semibold">Ошибки разбора</div>
              <details className="mt-2">
                <summary className="small">Показать ошибки</summary>
                <div className="col gap-1 mt-1.5">
                  {resolveReport.failed.map((entry) => (
                    <div key={entry.id} className="small">
                      #{entry.id}: {entry.error}
                    </div>
                  ))}
                </div>
              </details>
              <div className="row mt-2.5">
                <Button variant="secondary" onClick={() => setResolveReport(null)}>
                  Закрыть
                </Button>
              </div>
            </Card>
          ) : null}

          {bulkReport ? (
            <Card className="p-3 mt-2.5" data-testid="bulk-report">
              <div className="font-semibold">{bulkReport.title}</div>
              <details className="mt-2">
                <summary className="small">Показать ошибки</summary>
                <div className="col gap-1 mt-1.5">
                  {bulkReport.failed.map((entry) => (
                    <div key={entry.id} className="small">
                      #{entry.id}: {entry.error}
                    </div>
                  ))}
                </div>
              </details>
              <div className="row mt-2.5">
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

          <div className="col mt-3" ref={listRef}>
            {virtualGroups.map((group, index) => (
              <Card
                key={group.key}
                data-testid={`manual-group-${group.key}`}
                className={`p-3 ${index < virtualGroups.length - 1 ? "mb-3" : ""}`.trim()}
              >
                <div className="font-semibold">{group.label}</div>

                <div className="col mt-2.5">
                  {group.topSpacer ? <Spacer height={group.topSpacer} /> : null}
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
                  const showThumb = mode !== "focus" && visual.kind === "image";
                  const isIgnored = !!item.ignored;
                  const isProcessing = note?.content_status === "processing";
                  const ignoreBusy = ignoreBusyId === noteId;
                  const canIgnore = !!noteId && !ignoreBusyId;
                  const checked = !!selected[noteId];
                  const isActive = activeId === noteId;
                  const isSelectionMode = hasSelection;
                  const isQueueMode = mode !== "focus" && !isSelectionMode;
                  const isAudio = visual.kind === "audio";

                  return (
                    <div
                      key={noteId}
                      className="manualItem py-1"
                      data-testid={`manual-item-${noteId}`}
                      onClick={() => {
                        setActiveId(noteId);
                        if (isSelectionMode && selectedIds.length > 1 && selectedIds.includes(noteId)) {
                          openFocus(item);
                        }
                      }}
                    >
                      <div
                        className={`${isQueueMode ? "fileCard" : "fileRow"}${isActive ? " fileActive" : ""}`}
                        data-testid={isQueueMode ? "file-card" : "file-row"}
                      >
                        <Checkbox
                          checked={checked}
                          data-testid={`manual-item-checkbox-${noteId}`}
                          onClick={(event) => event.stopPropagation()}
                          onChange={(e) => setSelectedFor(noteId, e.target.checked)}
                        />

                        <div className={isQueueMode ? "fileCardHeader" : "fileRowHeader"}>
                          <FileVisual visual={visual} size={isQueueMode ? 56 : 36} showThumb={showThumb} />
                          <div className="fileMain">
                            {visual.kind === "image" ? (
                              <button
                                type="button"
                                className="fileTitle text-left"
                                data-testid={`inbox-label-${noteId}`}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  const src = getImageSrc(noteId);
                                  openImageModal(src, label);
                                }}
                              >
                                {label}
                              </button>
                            ) : (
                              <div className="fileTitle" data-testid={`inbox-label-${noteId}`}>
                                {label}
                              </div>
                            )}
                            {meta ? (
                              <div className="fileMeta">
                                {meta}
                              </div>
                            ) : null}
                            {isQueueMode ? (
                              <>
                                {isProcessing ? (
                                  <div className="fileNotice muted">Индексируется...</div>
                                ) : null}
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
                                {visual.kind === "image" ? (
                                  <div className="mt-2" data-testid={`queue-image-preview-${noteId}`}>
                                    <ImageViewer src={getImageSrc(noteId)} heightClass="h-24" />
                                  </div>
                                ) : null}
                              </>
                            ) : null}
                          </div>
                        </div>

                        {isQueueMode ? (
                          <div className="fileActions">
                            {isAudio ? (
                              <Button
                                data-testid={`manual-listen-${noteId}`}
                                variant="secondary"
                                onClick={() => openFocus(item)}
                                disabled={!noteId}
                                aria-label="Слушать"
                              >
                                Слушать
                              </Button>
                            ) : null}
                            <Button
                              data-testid={`manual-resolve-${noteId}`}
                              onClick={() => (item.conflict_reason || item.needs_review ? openResolve(item) : openFocus(item))}
                              disabled={!noteId}
                            >
                              Разобрать вручную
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
                {group.bottomSpacer ? <Spacer height={group.bottomSpacer} /> : null}
              </div>
            </Card>
          ))}
        </div>

        {!loading && !error && (hasMorePreview || previewItems.length) ? (
          <div className="mt-2" ref={loadMoreRef}>
            <div className="small muted mb-1.5">
              {search
                ? `Показано ${filteredItems.length}`
                : `Показано ${previewItems.length}${inboxTotal != null ? ` из ${inboxTotal}` : ""}`}
            </div>
            <Button
              data-testid="manual-load-more"
              onClick={() => void loadMorePreview()}
              disabled={loadMoreBusy}
              variant="secondary"
              className="w-full"
            >
              {loadMoreBusy ? "Загрузка..." : "Показать ещё"}
            </Button>
          </div>
        ) : null}
        </div>
      </div>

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
        title={focusMulti ? "Массовый разбор" : "Ручной разбор"}
      >
        {focusMulti ? (
          <>
            <div className="small" data-testid="focus-subtitle">
              Выбрано: {focusCount} файлов
            </div>
            <div className="small muted mt-1">
              Действие будет применено ко всем выбранным файлам
            </div>
            <Button
              variant="ghost"
              onClick={() => {
                clearSelection();
                closeFocus();
              }}
              className="mt-2 self-start"
              data-testid="focus-clear-selection"
            >
              Снять всё
            </Button>
            <Card className="p-2 mt-2.5">
              <div className="col overscroll-contain gap-2 max-h-[260px] overflow-y-auto" data-testid="focus-selected-list">
                {focusDisplayItems.length ? (
                  focusDisplayItems.map((entry) => {
                    const isAudio = entry.visual.kind === "audio";
                    const isImage = entry.visual.kind === "image";
                    const inlineAudioOpen = isAudio && focusInlineAudioId === entry.id;
                    const inlineImageOpen = isImage && focusInlineImageId === entry.id;
                    const inlineAudioSrc = entry.id ? `/api/files/${entry.id}/download` : "";
                    const inlineImageSrc = isImage ? getImageSrc(entry.id) : "";
                    const toggleInlineAudio = (event: MouseEvent<HTMLElement>) => {
                      if (!isAudio) return;
                      event.stopPropagation();
                      setFocusInlineAudioId((prev) => (prev === entry.id ? null : entry.id));
                      setFocusAudioStatusMulti("idle");
                      setFocusAudioErrorMulti(null);
                    };
                    const toggleInlineImage = (event: MouseEvent<HTMLElement>) => {
                      if (!isImage) return;
                      event.stopPropagation();
                      setFocusInlineImageId((prev) => (prev === entry.id ? null : entry.id));
                    };
                    return (
                      <div key={entry.id} className="col gap-2">
                        <div
                          className="row gap-2.5 items-center"
                          data-testid={`focus-selected-item-${entry.id}`}
                          onClick={(event) => {
                            if (isAudio) {
                              toggleInlineAudio(event);
                              return;
                            }
                            if (isImage) {
                              toggleInlineImage(event);
                              return;
                            }
                            setSelectedFor(entry.id, !selected[entry.id]);
                          }}
                        >
                          <Checkbox
                            checked={!!selected[entry.id]}
                            onClick={(event) => event.stopPropagation()}
                            onChange={(event) => setSelectedFor(entry.id, event.target.checked)}
                            aria-label={`?????????????? ${entry.title || "????????"}`}
                          />
                          {isAudio ? (
                            <button type="button" className="inline-flex items-center" onClick={toggleInlineAudio} aria-label="???????">
                              <FileVisual visual={entry.visual} size={28} showThumb={false} />
                            </button>
                          ) : isImage ? (
                            <button
                              type="button"
                              className="inline-flex items-center"
                              onClick={toggleInlineImage}
                              aria-label="????????"
                              data-testid={`focus-inline-toggle-${entry.id}`}
                            >
                              <FileVisual visual={entry.visual} size={28} showThumb={false} />
                            </button>
                          ) : (
                            <FileVisual visual={entry.visual} size={28} showThumb={false} />
                          )}
                          <div className="col gap-0.5 min-w-0">
                            {isAudio ? (
                              <button type="button" className="font-semibold truncate text-left" onClick={toggleInlineAudio}>
                                {entry.title || "????"}
                              </button>
                            ) : isImage ? (
                              <button
                                type="button"
                                className="font-semibold text-left"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  openImageModal(inlineImageSrc, entry.title);
                                }}
                              >
                                {entry.title || "????"}
                              </button>
                            ) : (
                              <div className="font-semibold truncate">{entry.title || "????"}</div>
                            )}
                            {entry.meta ? <div className="small muted">{entry.meta}</div> : null}
                              <FileVisual visual={entry.visual} size={28} showThumb={false} />
                            </button>
                          ) : (
                            <FileVisual visual={entry.visual} size={28} showThumb={false} />
                          )}
                          <div className="col gap-0.5 min-w-0">
                            {isAudio ? (
                              <button type="button" className="font-semibold truncate text-left" onClick={toggleInlineAudio}>
                                {entry.title || "????"}
                              </button>
                            ) : isImage ? (
                              <button
                                type="button"
                                className="font-semibold text-left"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  openImageModal(inlineImageSrc, entry.title);
                                }}
                              >
                                {entry.title || "????"}
                              </button>
                            ) : (
                              <div className="font-semibold truncate">{entry.title || "????"}</div>
                            )}
                            {entry.meta ? <div className="small muted">{entry.meta}</div> : null}
                              </button>
                            ) : (
                              <div className="font-semibold truncate">{entry.title || "????"}</div>
                            )}
                            {entry.meta ? <div className="small muted">{entry.meta}</div> : null}
                          </div>
                        </div>
                        {isAudio && inlineAudioOpen ? (
                          <div className="pl-9">
                            {focusAudioStatusMulti === "loading" ? (
                              <div className="small muted mb-2">???????? ?????...</div>
                            ) : null}
                            {focusAudioStatusMulti === "error" ? (
                              <div className="small text-[var(--danger)] mb-2">
                                {focusAudioErrorMulti || "?? ??????? ????????? ?????."}
                              </div>
                            ) : null}
                            <AudioPlayer
                              src={inlineAudioSrc}
                              autoPlay
                              onLoadStart={() => setFocusAudioStatusMulti("loading")}
                              onCanPlay={() => setFocusAudioStatusMulti("ready")}
                              onError={() => {
                                setFocusAudioStatusMulti("error");
                                setFocusAudioErrorMulti(null);
                              }}
                            />
                          </div>
                        ) : null}
                        {isImage && inlineImageOpen ? (
                          <div className="pl-9">
                            <ImageViewer
                              src={inlineImageSrc}
                              testId={`focus-inline-image-${entry.id}`}
                              heightClass="h-24"
                            />
                          </div>
                        ) : null}
                      </div>
                    );
                  })
                ) : (
                  <div className="small muted">{"\u041d\u0435\u0442 \u0444\u0430\u0439\u043b\u043e\u0432"}</div>
                )}
              </div>
            </Card>
            <div className="small muted mt-2">{"\u0422\u0438\u043f\u044b:"} {focusAggregate.types.map((entry) => `${entry.label} \u00d7${entry.count}`).join(", ") || "-"}</div>
            <div className="small muted mt-1">{"\u0418\u0441\u0442\u043e\u0447\u043d\u0438\u043a\u0438:"} {focusAggregate.sources.map((entry) => `${entry.label} \u00d7${entry.count}`).join(", ") || "-"}</div>
          </>
        ) : (
          <>
            <div className="small" data-testid="focus-subtitle">
              {focusSubtitle}
            </div>
            <Card className="p-3 mt-2.5">
              <div className="row gap-2.5 items-center">
                {focusVisual ? <FileVisual visual={focusVisual} size={32} showThumb={false} /> : null}
                <div className="col gap-1 min-w-0">
                  {focusImageEligible ? (
                    <button
                      type="button"
                      className="font-semibold text-left"
                      data-testid="focus-file-name"
                      onClick={() => openImageModal(focusImageSrc, focusDisplayTitle)}
                    >
                      {focusDisplayTitle || "????"}
                    </button>
                  ) : (
                    <div className="font-semibold" data-testid="focus-file-name">
                      {focusDisplayTitle || "????"}
                    </div>
                  )}
                  <div className="small">???: {focusDisplayType || "-"}</div>
                  <div className="small">????????: {focusDisplaySource || "-"}</div>
                </div>
              </div>
              {focusAudioEligible ? (
                <div className="mt-3 pt-3 border-t border-[var(--border)]" data-testid="focus-audio-player" aria-busy={focusAudioStatus === "loading"}>
                  {focusAudioStatus === "loading" ? (
                    <div className="small muted mb-2">{"Загрузка аудио..."}</div>
                  ) : null}
                  {focusAudioStatus === "error" ? (
                    <div className="small text-[var(--danger)] mb-2">
                      {focusAudioError || "Не удалось загрузить аудио."}
                    </div>
                  ) : null}
                  <AudioPlayer
                    src={focusAudioSrc}
                    onLoadStart={() => setFocusAudioStatus("loading")}
                    onCanPlay={() => setFocusAudioStatus("ready")}
                    onError={() => {
                      setFocusAudioStatus("error");
                      setFocusAudioError(null);
                    }}
                  />
                  <div className="row mt-2">
                    <a href={focusAudioSrc} target="_blank" rel="noreferrer" className="small muted underline">
                      {"Открыть/Скачать"}
                    </a>
                  </div>
                </div>
              ) : null}
              {focusImageEligible ? (
                <div className="mt-3 pt-3 border-t border-[var(--border)]" data-testid="focus-image-viewer">
                  <ImageViewer
                    src={focusImageSrc}
                    showLink
                    heightClass="h-40"
                  />
                </div>
              ) : null}
            </Card>
          </>
        )}

        <div className="flex flex-col gap-2 mt-3.5" data-testid="focus-actions">
          {focusMulti ? (
            <>
              <Button
                data-testid="manual-focus-bulk-resolve"
                onClick={() => {
                  triggerFocusPress("bulk-resolve");
                  focusResolveBulk();
                }}
                disabled={focusActionBusy}
                variant={focusPressedAction === "bulk-resolve" ? "primary" : "secondary"}
                size="sm"
                className="w-full"
              >
                <Archive size={16} strokeWidth={1.5} className="text-current opacity-85" /> Отправить в библиотеку ({focusCount})
              </Button>
              <Button
                data-testid="focus-create-rule"
                onClick={() => {
                  triggerFocusPress("create-rule");
                  openCreateRule();
                }}
                disabled={!focusCount || focusActionBusy}
                variant="secondary"
                size="sm"
                className="w-full"
              >
                <SlidersHorizontal size={16} strokeWidth={1.5} className="text-current opacity-85" /> Создать правило для всех
              </Button>
              <Button
                data-testid="manual-focus-bulk-tag"
                variant="secondary"
                onClick={() => {
                  triggerFocusPress("bulk-tag");
                  setTagModal({ open: true, noteIds: focusIds });
                }}
                disabled={focusActionBusy}
                size="sm"
                className="w-full"
              >
                <Tag size={16} strokeWidth={1.5} className="text-current opacity-85" /> Присвоить тег
              </Button>
              <Button
                data-testid="manual-focus-bulk-ignore"
                variant="secondary"
                onClick={() => {
                  triggerFocusPress("bulk-ignore");
                  setConfirmIgnore({ open: true, noteIds: focusIds });
                }}
                disabled={focusActionBusy}
                size="sm"
                className="w-full"
              >
                <Ban size={16} strokeWidth={1.5} className="text-current opacity-85" /> Игнорировать
              </Button>
              <Button
                data-testid="manual-focus-bulk-delete"
                variant="secondary"
                onClick={() => {
                  triggerFocusPress("bulk-delete");
                  setConfirmDelete({ open: true, noteIds: focusIds });
                }}
                disabled={focusActionBusy}
                size="sm"
                className="w-full mt-1 border-[var(--danger-border)] text-[var(--danger)] hover:(bg-[var(--danger-bg-hover)] border-[var(--danger-border-strong)])"
              >
                <Trash2 size={16} strokeWidth={1.5} className="text-current opacity-85" /> Удалить
              </Button>
            </>
          ) : (
            <>
              <Button
                data-testid="manual-focus-resolve"
                onClick={() => {
                  triggerFocusPress("resolve");
                  focusResolve();
                }}
                disabled={!focusId || focusActionBusy}
                variant={focusPressedAction === "resolve" ? "primary" : "secondary"}
                size="sm"
                className="w-full"
              >
                <Archive size={16} strokeWidth={1.5} className="text-current opacity-85" /> Отправить в библиотеку
              </Button>
              <Button
                data-testid="focus-create-rule"
                onClick={() => {
                  triggerFocusPress("create-rule");
                  openCreateRule();
                }}
                disabled={!focusId || focusActionBusy}
                variant="secondary"
                size="sm"
                className="w-full"
              >
                <SlidersHorizontal size={16} strokeWidth={1.5} className="text-current opacity-85" /> Создать правило
              </Button>
              <Button
                data-testid="manual-focus-tag"
                variant="secondary"
                onClick={() => {
                  triggerFocusPress("tag");
                  focusTag();
                }}
                disabled={!focusId || focusActionBusy}
                size="sm"
                className="w-full"
              >
                <Tag size={16} strokeWidth={1.5} className="text-current opacity-85" /> Присвоить тег
              </Button>
              <Button
                data-testid="manual-focus-ignore"
                variant="secondary"
                onClick={() => {
                  triggerFocusPress("ignore");
                  void focusIgnore();
                }}
                disabled={!focusId || focusActionBusy}
                size="sm"
                className="w-full"
              >
                <Ban size={16} strokeWidth={1.5} className="text-current opacity-85" /> Игнорировать
              </Button>
              <Button
                data-testid="manual-focus-delete"
                variant="secondary"
                onClick={() => {
                  triggerFocusPress("delete");
                  focusDelete();
                }}
                disabled={!focusId || focusActionBusy}
                size="sm"
                className="w-full mt-1 border-[var(--danger-border)] text-[var(--danger)] hover:(bg-[var(--danger-bg-hover)] border-[var(--danger-border-strong)])"
              >
                <Trash2 size={16} strokeWidth={1.5} className="text-current opacity-85" /> Удалить
              </Button>
            </>
          )}
        </div>
      </SideSheet>

      {createRuleOpen ? (
        <Modal open={createRuleOpen} onClose={closeCreateRule} align="top" testId="manual-create-rule">
          <div className="font-bold mb-2">АудиоАудио???? АудиоАудио????</div>
          <div className="col gap-2">
            <label className="row gap-2">
              <Radio
                name="create-rule-mode"
                checked={createRuleMode === "domain"}
                onChange={() => setCreateRuleMode("domain")}
              />
              ???? АудиоАудио??
            </label>
            <label className="row gap-2">
              <Radio
                name="create-rule-mode"
                checked={createRuleMode === "type"}
                onChange={() => setCreateRuleMode("type")}
              />
              ???? Аудио??? АудиоАудио
            </label>
            <label className="row gap-2">
              <Radio
                name="create-rule-mode"
                checked={createRuleMode === "extension"}
                onChange={() => setCreateRuleMode("extension")}
              />
              ???? АудиоАудиоАудиоАудио
            </label>
          </div>
          {createRuleMode === "domain" ? (
            <div className="col gap-2.5 mt-3">
              <div className="small">АудиоАудио</div>
              <Input
                placeholder="example.com"
                value={createRuleDomain}
                onChange={(e) => setCreateRuleDomain(e.target.value)}
              />
              <div className="small">Аудио?</div>
              <Input
                placeholder="#tag"
                value={createRuleTag}
                onChange={(e) => setCreateRuleTag(e.target.value)}
              />
            </div>
          ) : (
            <div className="col gap-2.5 mt-3">
              <div className="small">
                {createRuleMode === "type" ? "Аудио? АудиоАудио" : "АудиоАудиоАудиоАудио"}
              </div>
              <Input
                placeholder={createRuleMode === "type" ? "image/* Аудио? audio/*" : ".pdf"}
                value={createRuleFileKind}
                onChange={(e) => setCreateRuleFileKind(e.target.value)}
              />
              <div className="small">АудиоАудио</div>
              {domains.length ? (
                <Select
                  value={createRuleDomain}
                  onChange={(e) => setCreateRuleDomain(e.target.value)}
                >
                  {domains.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt === "unsorted" ? "АудиоАудиоАудио?" : opt}
                    </option>
                  ))}
                </Select>
              ) : (
                <div className="small">Аудио? АудиоАудиоАудио??? АудиоАудио????</div>
              )}
              <div className="small">Аудио?</div>
              <Input
                placeholder="#tag"
                value={createRuleTag}
                onChange={(e) => setCreateRuleTag(e.target.value)}
              />
            </div>
          )}
          <div className="row gap-2.5 mt-3">
            <Button variant="secondary" onClick={closeCreateRule}>
              АудиоАудио??
            </Button>
            <Button onClick={() => void submitCreateRule()} disabled={createRuleBusy}>
              {createRuleBusy ? "АудиоАудиоАудиоАудио..." : "АудиоАудио????"}
            </Button>
          </div>
        </Modal>
      ) : null}

      {confirmDelete.open ? (
        <Modal
          open={confirmDelete.open}
          onClose={() => setConfirmDelete({ open: false, noteIds: [] })}
          align="top"
          testId="manual-confirm-delete"
        >
          <div className="font-bold mb-2">
            {confirmDelete.noteIds.length > 1 ? "АудиоАудио???? АудиоАудиоАудио??? АудиоАудио?" : "АудиоАудио???? Аудио????"}
          </div>
          {confirmDelete.noteIds.length > 1 ? (
            <div className="small mb-2">
              АудиоАудиоАудио? АудиоАудио АудиоАудиоАудио??? ???? Аудио??? АудиоАудиоАудио??? АудиоАудио??
            </div>
          ) : null}
          <div className="row mt-3">
            <Button
              data-testid="manual-confirm-delete-no"
              className="flex-1"
              onClick={() => setConfirmDelete({ open: false, noteIds: [] })}
              disabled={actionBusy}
            >
              АудиоАудио??
            </Button>
            <Button
              data-testid="manual-confirm-delete-yes"
              variant="primary"
              className="flex-1"
              onClick={() => void applyBulkDelete(confirmDelete.noteIds)}
              disabled={actionBusy}
            >
              АудиоАудио????
            </Button>
          </div>
        </Modal>
      ) : null}

      <ConfirmSheet
        open={confirmIgnore.open}
        title="Игнорировать выбранные файлы?"
        description="Действие будет применено ко всем выбранным файлам"
        confirmText="Игнорировать"
        testId="manual-confirm-ignore"
        onCancel={() => setConfirmIgnore({ open: false, noteIds: [] })}
        onConfirm={() => void confirmIgnoreApply()}
      />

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

      {imageModal.open ? (
        <Modal open={imageModal.open} onClose={closeImageModal} align="center" testId="image-viewer-modal">
          <div className="row items-center justify-between mb-2">
            <div className="font-semibold truncate">{imageModal.title || "???????????"}</div>
            <button type="button" onClick={closeImageModal} className="h-7 w-7 inline-flex items-center justify-center rounded-full border border-[var(--border)]">
              <X size={14} strokeWidth={1.7} className="text-[var(--text)]" />
            </button>
          </div>
          <div className="rounded border border-[var(--border)] bg-[var(--surface)] p-2">
            <img src={imageModal.src} alt="" className="w-full max-h-[70vh] object-contain" />
          </div>
          <div className="row mt-3">
            <a href={imageModal.src} target="_blank" rel="noreferrer" className="small muted underline">
              ???????/???????
            </a>
          </div>
        </Modal>
      ) : null}

      {tagModal.open ? (
        <Modal
          open={tagModal.open}
          onClose={() => setTagModal({ open: false, noteIds: [] })}
          align="top"
          testId="manual-tag-modal"
        >
          <div className="font-bold mb-2">АудиоАудиоАудио? Аудио?</div>
          <Input
            data-testid="manual-tag-input"
            placeholder="#tag"
            value={tagValue}
            onChange={(e) => setTagValue(e.target.value)}
          />
          <div className="row mt-3">
            <Button
              data-testid="manual-tag-cancel"
              className="flex-1"
              onClick={() => setTagModal({ open: false, noteIds: [] })}
              disabled={actionBusy}
            >
              АудиоАудио??
            </Button>
            <Button
              data-testid="manual-tag-apply"
              variant="primary"
              className="flex-1"
              onClick={() => void applyBulkTag(tagModal.noteIds)}
              disabled={actionBusy || !normalizeTagName(tagValue) || isSystemTag(normalizeTagName(tagValue))}
            >
              АудиоАудиоАудио???
            </Button>
          </div>
        </Modal>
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














