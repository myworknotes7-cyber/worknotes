import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import AppShell from "../components/AppShell";
import ResolveModal, { ResolveChoice, ResolveRule } from "../components/ResolveModal";
import ToastUndo from "../components/ToastUndo";
import { previewAutoSort, resolveAutoSortApply, ignoreAutoSort } from "../api/inbox";
import { bulkAddTag, bulkArchive } from "../api/bulk";
import { deleteNote, archiveNote, getNote, listNotes, NoteItem } from "../api/notes";
import { addTag } from "../api/tags";
import { Button, Card, Input } from "../../ui/primitives";
import { EmptyState, ErrorState, LoadingCard } from "../../ui/feedback";

type PreviewItemRule = {
  rule_id?: number | null;
  name?: string | null;
  domain?: string | null;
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

const GROUPS: Array<{ key: GroupKey; label: string }> = [
  { key: "no_rule", label: "No rule" },
  { key: "conflict", label: "Conflict" },
  { key: "needs_review", label: "Needs review" },
];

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

function getNoteLabel(note: {
  id?: number;
  note_id?: number;
  file_name?: string | null;
  fileName?: string | null;
  mime?: string | null;
  text_preview?: string | null;
  textPreview?: string | null;
  title?: string | null;
  url?: string | null;
  primary_domain?: string | null;
  detected_url?: string | null;
  detected_urls?: string[] | null;
  reason?: string | null;
} | null): string {
  if (!note) return "";
  const fileName = note.file_name || note.fileName || "";
  const mime = note.mime || "";
  if (fileName) return mime ? `${fileName} (${mime})` : fileName;

  const preview = (note.text_preview || note.textPreview || note.title || "").trim();
  if (preview) return preview;

  const url = note.url || "";
  if (url) return url;

  const detectedUrl = note.detected_url || (note.detected_urls && note.detected_urls[0]) || "";
  const fallback = note.primary_domain || detectedUrl || note.reason || "";
  if (fallback) return fallback;

  const noteId = note.id ?? note.note_id;
  return noteId ? `Note ${noteId}` : "Note";
}

export default function ProcessInbox(props: { token: string }) {
  const nav = useNavigate();
  const [previewItems, setPreviewItems] = useState<PreviewItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showIgnored, setShowIgnored] = useState(false);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Record<number, true>>({});
  const [selectionBarHidden, setSelectionBarHidden] = useState(false);
  const [localTags, setLocalTags] = useState<Record<number, string[]>>({});
  const [actionBusy, setActionBusy] = useState(false);
  const [ignoreBusyId, setIgnoreBusyId] = useState<number | null>(null);

  const [resolveOpen, setResolveOpen] = useState(false);
  const [resolveItem, setResolveItem] = useState<PreviewItem | null>(null);
  const [resolveChoice, setResolveChoice] = useState<ResolveChoice>({
    domain: "",
    ruleId: "",
    applySystemTags: true,
  });
  const [resolveError, setResolveError] = useState<string | null>(null);
  const [resolveLoading, setResolveLoading] = useState(false);

  const [focusIds, setFocusIds] = useState<number[]>([]);
  const [focusIndex, setFocusIndex] = useState(0);
  const [focusView, setFocusView] = useState<"player" | "list">("player");
  const [focusNote, setFocusNote] = useState<NoteItem | null>(null);
  const [focusBusy, setFocusBusy] = useState(false);
  const [focusSelectedIds, setFocusSelectedIds] = useState<number[]>([]);
  const [inboxItems, setInboxItems] = useState<NoteItem[]>([]);
  const [resumeFocus, setResumeFocus] = useState<{ ids: number[]; index: number } | null>(null);
  const [focusReturnView, setFocusReturnView] = useState<"list" | null>(null);

  const [confirmDelete, setConfirmDelete] = useState<ConfirmState>({ open: false, noteIds: [] });
  const [tagModal, setTagModal] = useState<TagState>({ open: false, noteIds: [] });
  const [tagValue, setTagValue] = useState("");

  const [toastOpen, setToastOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState("");

  function formatErrorMessage(err: any, fallback: string) {
    const detail = err?.detail || err?.message;
    if (detail === "NOTE_NOT_FOUND") return "Note not found";
    return detail || fallback;
  }

  async function loadPreview() {
    if (!props.token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await previewAutoSort(props.token, { include_tagged: false, include_ignored: showIgnored });
      const items = (res?.items ?? []) as PreviewItem[];
      setPreviewItems(items);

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
    } catch (e: any) {
      setError(e?.message ?? "Failed to load manual queue");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadPreview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.token, showIgnored]);

  function candidateDomains(item: PreviewItem): string[] {
    const domains = item.candidates_domains ?? [];
    const primary = item.primary_domain ?? "";
    const combined = primary && !domains.includes(primary) ? [primary, ...domains] : domains;
    return combined.filter((d): d is string => !!d);
  }

  function rulesForDomain(item: PreviewItem, domain: string): ResolveRule[] {
    const rules = item.candidate_rules ?? [];
    if (!domain) return rules;
    return rules.filter((rule) => {
      const matchDomain = (rule.match_domain ?? "").trim();
      return !matchDomain || matchDomain === domain;
    });
  }

  function defaultResolveChoice(item: PreviewItem): ResolveChoice {
    const domains = candidateDomains(item);
    const domain = domains[0] ?? "";
    let ruleId = "";
    const selectedRuleId = item.selected_rule_id;
    if (selectedRuleId != null) {
      const available = rulesForDomain(item, domain);
      const selectedId = String(selectedRuleId);
      if (available.some((rule) => String(rule.rule_id ?? "") === selectedId)) {
        ruleId = selectedId;
      }
    }
    return { domain, ruleId, applySystemTags: true };
  }

  function openResolve(item: PreviewItem) {
    setResolveItem(item);
    setResolveChoice(defaultResolveChoice(item));
    setResolveError(null);
    setResolveLoading(false);
    setResolveOpen(true);
  }

  function closeResolve() {
    setResolveOpen(false);
    setResolveItem(null);
    setResolveError(null);
    setResolveLoading(false);
    setResumeFocus(null);
  }

  function updateResolveChoice(patch: Partial<ResolveChoice>) {
    setResolveChoice((prev) => {
      const next = { ...prev, ...patch };
      if (patch.domain !== undefined && resolveItem) {
        const available = rulesForDomain(resolveItem, patch.domain);
        const hasRule = available.some((rule) => String(rule.rule_id ?? "") === next.ruleId);
        if (!hasRule) next.ruleId = "";
      }
      return next;
    });
  }

  const resolveDomains = resolveItem ? candidateDomains(resolveItem) : [];
  const resolveRules = resolveItem ? rulesForDomain(resolveItem, resolveChoice.domain) : [];
  const resolveNoteId = resolveItem?.note_id ?? null;

  let resolveDisabledReason: string | null = null;
  if (resolveOpen && resolveItem) {
    if (!resolveNoteId) {
      resolveDisabledReason = "Missing note id";
    } else if (!resolveDomains.length) {
      resolveDisabledReason = "No domains returned from server";
    } else if (!resolveChoice.domain) {
      resolveDisabledReason = "Choose domain";
    } else if (resolveItem.conflict_reason === "MULTI_RULE" && !(resolveItem.candidate_rules ?? []).length) {
      resolveDisabledReason = "No rules returned from server";
    }
  }

  async function onResolveApply() {
    if (!props.token || resolveLoading || !resolveItem) return;
    const noteId = resolveItem.note_id ?? 0;
    if (!noteId || resolveDisabledReason) return;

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
      const addedCount = res.added_tags?.length ?? 0;
      setToastMsg(`Applied: ${addedCount}`);
      setToastOpen(true);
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
        setSelected((prev) => {
          if (!prev[noteId]) return prev;
          const next = { ...prev };
          delete next[noteId];
          return next;
        });
      }
    } catch (e: any) {
      const msg = e?.detail || e?.message || "Resolve failed";
      setResolveError(msg);
      setToastMsg(msg);
      setToastOpen(true);
    } finally {
      setResolveLoading(false);
    }
  }

  async function onIgnore(item: PreviewItem, ignored: boolean) {
    if (!props.token || ignoreBusyId) return;
    const noteId = item.note_id ?? 0;
    if (!noteId) return;

    setIgnoreBusyId(noteId);
    try {
      await ignoreAutoSort(props.token, { note_id: noteId, ignored });
      await loadPreview();
    } catch (e: any) {
      setToastMsg(formatErrorMessage(e, "Ignore failed"));
      setToastOpen(true);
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

  useEffect(() => {
    if (!selectedIds.length) setSelectionBarHidden(false);
  }, [selectedIds.length]);

  const focusId = focusIds[focusIndex] ?? 0;
  const focusItem = useMemo(() => {
    if (!focusId) return null;
    return previewItems.find((item) => item.note_id === focusId) ?? null;
  }, [previewItems, focusId]);
  const focusCount = focusIds.length;
  const noteById = useMemo(() => {
    const map = new Map<number, NoteItem>();
    for (const item of inboxItems) {
      map.set(item.id, item);
    }
    return map;
  }, [inboxItems]);
  const focusTitle = useMemo(() => {
    if (!focusId) return "";
    const note = focusNote || noteById.get(focusId) || (focusItem ? { ...focusItem, id: focusId } : { id: focusId });
    return getNoteLabel(note);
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

  async function applyBulkIgnore() {
    if (!props.token || actionBusy || !selectedIds.length) return;
    setActionBusy(true);
    try {
      for (const id of selectedIds) {
        await ignoreAutoSort(props.token, { note_id: id, ignored: true });
      }
      clearSelection();
      await loadPreview();
      setToastMsg("Ignored selected");
      setToastOpen(true);
    } catch (e: any) {
      setToastMsg(formatErrorMessage(e, "Bulk ignore failed"));
      setToastOpen(true);
    } finally {
      setActionBusy(false);
    }
  }

  async function applyBulkArchive() {
    if (!props.token || actionBusy || !selectedIds.length) return;
    setActionBusy(true);
    try {
      if (selectedIds.length === 1) {
        await archiveNote(props.token, selectedIds[0]);
      } else {
        await bulkArchive(props.token, selectedIds);
      }
      clearSelection();
      await loadPreview();
      setToastMsg("Archived selected");
      setToastOpen(true);
    } catch (e: any) {
      setToastMsg(formatErrorMessage(e, "Bulk archive failed"));
      setToastOpen(true);
    } finally {
      setActionBusy(false);
    }
  }

  async function applyBulkDelete(noteIds: number[]) {
    if (!props.token || actionBusy || !noteIds.length) return;
    setActionBusy(true);
    try {
      for (const id of noteIds) {
        await deleteNote(props.token, id);
      }
      setConfirmDelete({ open: false, noteIds: [] });
      const focusNoteId = focusId;
      const playerSingle = focusView === "player" && focusNoteId && noteIds.length === 1 && noteIds[0] === focusNoteId && focusIds.length > 1;
      if (playerSingle) {
        advanceFocusAfterRemoval(focusNoteId);
      } else if (focusNoteId && noteIds.includes(focusNoteId)) {
        closeFocus();
      }
      if (!playerSingle) {
        clearSelection();
      }
      await loadPreview();
      setToastMsg("Deleted selected");
      setToastOpen(true);
    } catch (e: any) {
      setToastMsg(formatErrorMessage(e, "Bulk delete failed"));
      setToastOpen(true);
    } finally {
      setActionBusy(false);
    }
  }

  async function applyBulkTag(noteIds: number[]) {
    const normalized = normalizeTagName(tagValue);
    if (!props.token || actionBusy || !noteIds.length || !normalized) return;
    setActionBusy(true);
    try {
      if (noteIds.length === 1) {
        await addTag(props.token, noteIds[0], normalized);
      } else {
        await bulkAddTag(props.token, noteIds, normalized);
      }
      setTagValue("");
      setTagModal({ open: false, noteIds: [] });
      const focusNoteId = focusId;
      const playerSingle = focusView === "player" && focusNoteId && noteIds.length === 1 && noteIds[0] === focusNoteId && focusIds.length > 1;
      if (playerSingle) {
        advanceFocusAfterRemoval(focusNoteId);
      } else if (focusNoteId && noteIds.includes(focusNoteId)) {
        closeFocus();
      }
      if (!playerSingle) {
        clearSelection();
      }
      await loadPreview();
      setPreviewItems((prev) =>
        prev.map((item) => {
          const id = item.note_id ?? 0;
          if (!id || !noteIds.includes(id)) return item;
          const merged = Array.from(new Set([...(item.tags_to_add ?? []), normalized]));
          return { ...item, tags_to_add: merged };
        })
      );
      setLocalTags((prev) => {
        const next: Record<number, string[]> = { ...prev };
        for (const id of noteIds) {
          const existing = next[id] ?? [];
          if (!existing.includes(normalized)) next[id] = [...existing, normalized];
        }
        return next;
      });
      setToastMsg(`Tagged ${normalized}`);
      setToastOpen(true);
    } catch (e: any) {
      setToastMsg(formatErrorMessage(e, "Bulk tag failed"));
      setToastOpen(true);
    } finally {
      setActionBusy(false);
    }
  }

  function openFocusIds(ids: number[], startId?: number) {
    if (!ids.length) return;
    const index = startId ? Math.max(0, ids.indexOf(startId)) : 0;
    setFocusIds(ids);
    setFocusIndex(index >= 0 ? index : 0);
    setFocusView(ids.length > 5 ? "list" : "player");
    setFocusReturnView(ids.length > 1 ? "list" : null);
    setFocusSelectedIds([]);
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
    setFocusSelectedIds([]);
  }

  function clearFocusList() {
    closeFocus();
    setSelected({});
    setSelectionBarHidden(false);
  }

  function removeFromFocus(noteId: number) {
    const currentView = focusView;
    const currentIndex = focusIndex;
    const currentFocusId = focusId;

    setFocusIds((prev) => {
      const index = prev.indexOf(noteId);
      if (index === -1) return prev;

      const nextIds = prev.filter((id) => id !== noteId);
      if (!nextIds.length) {
        setFocusIndex(0);
        setFocusView("player");
        setFocusNote(null);
        setFocusBusy(false);
        setFocusReturnView(null);
        setFocusSelectedIds([]);
        return [];
      }

      if (currentView === "player") {
        if (noteId === currentFocusId) {
          const nextIndex = Math.min(currentIndex, nextIds.length - 1);
          setFocusIndex(nextIndex);
        } else if (index < currentIndex) {
          setFocusIndex(Math.max(0, currentIndex - 1));
        }
      } else if (currentIndex >= nextIds.length) {
        setFocusIndex(Math.max(0, nextIds.length - 1));
      }

      if (nextIds.length <= 1) {
        setFocusReturnView(null);
      }
      setFocusSelectedIds((selectedPrev) => selectedPrev.filter((id) => id !== noteId));
      return nextIds;
    });
  }

  function toggleFocusSelected(noteId: number) {
    setFocusSelectedIds((prev) =>
      prev.includes(noteId) ? prev.filter((id) => id !== noteId) : [...prev, noteId]
    );
  }

  function removeSelectedFromFocus() {
    if (!focusSelectedIds.length) return;
    const removeSet = new Set(focusSelectedIds);
    const currentId = focusIds[focusIndex];
    const oldIndexOfCurrent = focusIds.indexOf(currentId);
    const nextIds = focusIds.filter((id) => !removeSet.has(id));

    if (!nextIds.length) {
      closeFocus();
      return;
    }

    if (focusView === "player") {
      if (removeSet.has(currentId)) {
        setFocusIndex(Math.min(focusIndex, nextIds.length - 1));
      } else {
        const removedBefore = focusIds.slice(0, oldIndexOfCurrent).filter((id) => removeSet.has(id)).length;
        setFocusIndex(Math.max(0, focusIndex - removedBefore));
      }
    }

    if (nextIds.length <= 1) {
      setFocusReturnView(null);
    }

    setFocusIds(nextIds);
    setFocusSelectedIds([]);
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
          setToastMsg(formatErrorMessage(e, "Failed to load note details"));
          setToastOpen(true);
        }
      } finally {
        if (!cancelled) setFocusBusy(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [focusId, focusView, props.token]);

  async function focusArchive() {
    if (!focusId) return;
    setActionBusy(true);
    try {
      await archiveNote(props.token, focusId);
      await loadPreview();
      advanceFocusAfterRemoval(focusId);
      setToastMsg("Archived");
      setToastOpen(true);
    } catch (e: any) {
      setToastMsg(formatErrorMessage(e, "Archive failed"));
      setToastOpen(true);
    } finally {
      setActionBusy(false);
    }
  }

  async function focusIgnore() {
    if (!focusItem) return;
    await onIgnore(focusItem, true);
    advanceFocusAfterRemoval(focusItem.note_id ?? 0);
  }

  function focusResolve() {
    if (!focusItem) return;
    setResumeFocus({ ids: focusIds, index: focusIndex });
    closeFocus();
    openResolve(focusItem);
  }

  function focusTag() {
    if (!focusId) return;
    setTagModal({ open: true, noteIds: [focusId] });
  }

  function focusDelete() {
    if (!focusId) return;
    setConfirmDelete({ open: true, noteIds: [focusId] });
  }

  async function applyFocusBulkArchive() {
    if (!props.token || actionBusy || !focusIds.length) return;
    setActionBusy(true);
    try {
      if (focusIds.length === 1) {
        await archiveNote(props.token, focusIds[0]);
      } else {
        await bulkArchive(props.token, focusIds);
      }
      closeFocus();
      clearSelection();
      await loadPreview();
      setToastMsg("Archived selected");
      setToastOpen(true);
    } catch (e: any) {
      setToastMsg(formatErrorMessage(e, "Archive failed"));
      setToastOpen(true);
    } finally {
      setActionBusy(false);
    }
  }

  async function applyFocusBulkIgnore() {
    if (!props.token || actionBusy || !focusIds.length) return;
    setActionBusy(true);
    try {
      for (const id of focusIds) {
        await ignoreAutoSort(props.token, { note_id: id, ignored: true });
      }
      closeFocus();
      clearSelection();
      await loadPreview();
      setToastMsg("Ignored selected");
      setToastOpen(true);
    } catch (e: any) {
      setToastMsg(formatErrorMessage(e, "Ignore failed"));
      setToastOpen(true);
    } finally {
      setActionBusy(false);
    }
  }


  return (
    <AppShell
      title="Manual queue"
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
      <div className="col">
        <div className="row" style={{ gap: 10, alignItems: "center" }}>
          <Input
            data-testid="manual-search"
            placeholder="Search manual queue"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <label className="small" style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input type="checkbox" checked={showIgnored} onChange={(e) => setShowIgnored(e.target.checked)} />
            Show ignored
          </label>
          <Button variant="secondary" onClick={() => void loadPreview()} disabled={loading}>
            Refresh
          </Button>
        </div>

        {selectedIds.length && !selectionBarHidden ? (
          <div className="selectionOverlay" data-testid="selection-toolbar">
            <Card className="p-3 selectionCard">
              <div className="row" style={{ gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <div data-testid="selection-count">Selected: {selectedIds.length}</div>
                <Button data-testid="selection-select-all" onClick={selectAllVisible} disabled={actionBusy}>
                  Select all
                </Button>
                <Button data-testid="selection-clear" variant="secondary" onClick={clearSelection} disabled={actionBusy}>
                  Clear
                </Button>
                <Button data-testid="selection-ignore" onClick={applyBulkIgnore} disabled={actionBusy}>
                  Ignore
                </Button>
                <Button data-testid="selection-archive" onClick={applyBulkArchive} disabled={actionBusy}>
                  Archive
                </Button>
                <Button
                  data-testid="selection-delete"
                  variant="secondary"
                  onClick={() => setConfirmDelete({ open: true, noteIds: selectedIds })}
                  disabled={actionBusy}
                >
                  Delete
                </Button>
                <Button
                  data-testid="selection-tag"
                  variant="secondary"
                  onClick={() => setTagModal({ open: true, noteIds: selectedIds })}
                  disabled={actionBusy}
                >
                  Tag
                </Button>
                <Button data-testid="selection-focus" onClick={() => openFocusIds(selectedIds)} disabled={actionBusy}>
                  Focus
                </Button>
                <Button data-testid="selection-hide" variant="ghost" onClick={() => setSelectionBarHidden(true)} disabled={actionBusy}>
                  Hide
                </Button>
              </div>
            </Card>
          </div>
        ) : null}

        {loading ? <LoadingCard message="Loading manual queue..." /> : null}
        {!loading && error ? (
          <ErrorState title="Failed to load" message={error} actionLabel="Retry" onAction={() => void loadPreview()} />
        ) : null}

        {!loading && !error && filteredItems.length === 0 ? (
          <EmptyState
            title="Manual queue is empty"
            hint={search ? "No matches for this search." : "No leftover items."}
          />
        ) : null}

        <div className="col" style={{ marginTop: 12 }}>
          {grouped.map((group) => (
            <Card key={group.key} className="p-3" data-testid={`manual-group-${group.key}`}>
              <div style={{ fontWeight: 700 }}>{group.label}</div>

              <div className="col" style={{ marginTop: 10 }}>
                {group.items.map((item) => {
                  const noteId = item.note_id ?? 0;
                  const appliedTags = localTags[noteId] ?? [];
                  const tagsList = [
                    ...(item.tags_to_add ?? []).filter(Boolean),
                    ...appliedTags,
                  ];
                  const tags = tagsList.length ? Array.from(new Set(tagsList)).join(" ") : "-";
                  const url = item.detected_urls?.[0] ?? "";
                  const confidenceValue = typeof item.confidence === "number" ? item.confidence.toFixed(2) : null;
                  const conflictReason = item.conflict_reason;
                  const explanations = item.explanations ?? [];
                  const showDiagnostics = Boolean(confidenceValue || conflictReason || explanations.length);
                  const isIgnored = !!item.ignored;
                  const ignoreBusy = ignoreBusyId === noteId;
                  const canIgnore = !!noteId && !ignoreBusyId;
                  const checked = !!selected[noteId];
                  const label = getNoteLabel({ ...item, ...(noteById.get(noteId) ?? {}), id: noteId });

                  return (
                    <div key={noteId} className="row" style={{ gap: 10, alignItems: "flex-start" }} data-testid={`inbox-item-${noteId}`}>
                      <input
                        type="checkbox"
                        checked={checked}
                        data-testid={`inbox-select-${noteId}`}
                        onChange={(e) => setSelectedFor(noteId, e.target.checked)}
                      />

                      <div style={{ flex: 1 }}>
                        <div>
                          <b>#{noteId}</b>{" "}
                          <span className="small muted" data-testid={`inbox-label-${noteId}`}>
                            {label}
                          </span>
                        </div>
                        <div className="small muted" style={{ marginTop: 4 }}>Tags: {tags}</div>
                        {url ? <div className="small muted" style={{ marginTop: 4, wordBreak: "break-all" }}>{url}</div> : null}

                        {item.needs_review ? (
                          <div className="small" style={{ marginTop: 6, color: "#b85b00" }}>Needs review</div>
                        ) : null}
                        {isIgnored ? (
                          <div className="small muted" style={{ marginTop: 6 }}>ignored</div>
                        ) : null}

                        <div className="row" style={{ marginTop: 8, gap: 8, flexWrap: "wrap" }}>
                          <Button data-testid={`manual-resolve-${noteId}`} onClick={() => openResolve(item)} disabled={!noteId}>
                            Resolve
                          </Button>
                          <Button
                            variant="secondary"
                            data-testid={`manual-ignore-${noteId}`}
                            onClick={() => void onIgnore(item, !isIgnored)}
                            disabled={!canIgnore || ignoreBusy}
                          >
                            {isIgnored ? "Restore" : "Ignore"}
                          </Button>
                          <Button
                            variant="ghost"
                            data-testid={`manual-open-focus-${noteId}`}
                            onClick={() => void openFocus(item)}
                            disabled={!noteId}
                          >
                            Focus
                          </Button>
                        </div>

                        {showDiagnostics ? (
                          <div className="small muted" style={{ marginTop: 8 }}>
                            {confidenceValue ? <div>confidence: {confidenceValue}</div> : null}
                            {conflictReason ? <div>reason: {conflictReason}</div> : null}
                            {explanations.length ? <div>explanations: {explanations.join("; ")}</div> : null}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          ))}
        </div>
      </div>

      <ResolveModal
        open={resolveOpen}
        noteId={resolveNoteId}
        domains={resolveDomains}
        rules={resolveRules}
        primaryDomain={resolveItem?.primary_domain}
        choice={resolveChoice}
        busy={resolveLoading}
        error={resolveError}
        applyDisabledReason={resolveDisabledReason}
        topAligned
        onClose={closeResolve}
        onApply={onResolveApply}
        onChange={updateResolveChoice}
      />

      {focusIds.length ? (
        <div className="sheetBackdrop sheetBackdropTop" data-testid="manual-focus" onClick={closeFocus} role="dialog" aria-modal="true">
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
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
                    Back
                  </Button>
                ) : null}
                <div style={{ fontWeight: 800 }} data-testid="focus-title">
                  {focusId
                    ? focusView === "player" && focusCount > 1
                      ? `Focus #${focusId} (${focusIndex + 1}/${focusCount})`
                      : `Focus #${focusId}`
                    : "Focus"}
                </div>
              </div>
              <Button
                variant="ghost"
                data-testid="manual-focus-close"
                onClick={closeFocus}
                className="h-9 w-10 justify-center px-0"
                style={{ border: "none", boxShadow: "none" }}
              >
                X
              </Button>
            </div>
            <div className="small" style={{ marginTop: 4 }} data-testid="focus-subtitle">
              {focusTitle}
            </div>

            {focusView === "list" ? (
              <>
                <div className="row" style={{ marginTop: 8, alignItems: "center", gap: 8 }}>
                  <div className="small" data-testid="manual-focus-list-count">
                    Selected: {focusCount}
                  </div>
                  <Button data-testid="focus-clear-list" variant="ghost" onClick={clearFocusList}>
                    Clear focus list
                  </Button>
                  <Button
                    data-testid="focus-remove-selected"
                    variant="secondary"
                    onClick={removeSelectedFromFocus}
                    disabled={!focusSelectedIds.length}
                  >
                    Remove selected ({focusSelectedIds.length})
                  </Button>
                </div>
                <div className="focusList" data-testid="focus-list">
                  {focusIds.map((id, index) => {
                    const item = previewItems.find((entry) => entry.note_id === id);
                    const title = getNoteLabel({ ...item, ...(noteById.get(id) ?? {}), id });
                    const isFocusSelected = focusSelectedIds.includes(id);
                    return (
                      <div
                        key={id}
                        className="focusListItem"
                        data-testid={`manual-focus-list-item-${id}`}
                        onClick={() => {
                          setFocusIndex(index);
                          if (focusIds.length > 1) setFocusReturnView("list");
                          setFocusView("player");
                        }}
                      >
                        <input
                          type="checkbox"
                          data-testid={`focus-select-${id}`}
                          checked={isFocusSelected}
                          onClick={(event) => event.stopPropagation()}
                          onChange={() => toggleFocusSelected(id)}
                        />
                        <button
                          type="button"
                          className="focusListSelect"
                          onClick={(event) => event.preventDefault()}
                        >
                          <span className="small">#{id}</span>
                          <span className="focusListTitle" data-testid={`focus-list-label-${id}`}>{title}</span>
                        </button>
                        <Button
                          data-testid={`focus-remove-${id}`}
                          variant="ghost"
                          onClick={(event) => {
                            event.stopPropagation();
                            removeFromFocus(id);
                          }}
                        >
                          Remove
                        </Button>
                      </div>
                    );
                  })}
                </div>

                <div className="row" style={{ marginTop: 14, gap: 8, flexWrap: "wrap" }}>
                  <Button data-testid="manual-focus-bulk-ignore" onClick={applyFocusBulkIgnore} disabled={actionBusy}>
                    Ignore
                  </Button>
                  <Button data-testid="manual-focus-bulk-archive" onClick={applyFocusBulkArchive} disabled={actionBusy}>
                    Archive
                  </Button>
                  <Button
                    data-testid="manual-focus-bulk-delete"
                    variant="secondary"
                    onClick={() => setConfirmDelete({ open: true, noteIds: focusIds })}
                    disabled={actionBusy}
                  >
                    Delete
                  </Button>
                  <Button
                    data-testid="manual-focus-bulk-tag"
                    variant="secondary"
                    onClick={() => setTagModal({ open: true, noteIds: focusIds })}
                    disabled={actionBusy}
                  >
                    Tag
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
                        Prev
                      </Button>
                      <Button
                        data-testid="manual-focus-next"
                        variant="secondary"
                        onClick={() => setFocusIndex((prev) => Math.min(focusCount - 1, prev + 1))}
                        disabled={focusIndex >= focusCount - 1}
                      >
                        Next
                      </Button>
                    </div>
                  </div>
                ) : null}

                <div style={{ marginTop: 10 }} data-testid="focus-player">
                  {focusNote ? (
                    <>
                      <div className="small">{focusNote.type.toUpperCase()} - {new Date(focusNote.created_at).toLocaleString()}</div>
                      <div style={{ marginTop: 10, fontSize: 15, fontWeight: 600, lineHeight: 1.35 }}>
                        {focusNote.text_preview || "(empty)"}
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
                        Tags: {Array.from(new Set([...(focusNote.tags ?? []), ...(localTags[focusId] ?? [])])).join(" ") || "-"}
                      </div>
                    </>
                  ) : (
                    <div className="small">{focusBusy ? "Loading..." : "No details"}</div>
                  )}
                </div>

                <div className="row" style={{ marginTop: 14, gap: 8, flexWrap: "wrap" }}>
                  <Button data-testid="manual-focus-resolve" onClick={focusResolve} disabled={!focusId}>
                    Resolve
                  </Button>
                  <Button data-testid="manual-focus-ignore" variant="secondary" onClick={focusIgnore} disabled={!focusId}>
                    Ignore
                  </Button>
                  <Button data-testid="manual-focus-tag" variant="secondary" onClick={focusTag} disabled={!focusId}>
                    Tag
                  </Button>
                  <Button data-testid="manual-focus-archive" variant="secondary" onClick={focusArchive} disabled={!focusId}>
                    Archive
                  </Button>
                  <Button data-testid="manual-focus-delete" variant="secondary" onClick={focusDelete} disabled={!focusId}>
                    Delete
                  </Button>
                  <Button data-testid="focus-remove-current" variant="ghost" onClick={() => removeFromFocus(focusId)} disabled={!focusId}>
                    Remove
                  </Button>
                </div>
              </>
            )}
          </div>
        </div>
      ) : null}

      {confirmDelete.open ? (
        <div className="sheetBackdrop sheetBackdropTop" data-testid="manual-confirm-delete" onClick={() => setConfirmDelete({ open: false, noteIds: [] })} role="dialog" aria-modal="true">
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div style={{ fontWeight: 800, marginBottom: 8 }}>Delete selected notes?</div>
            <div className="row" style={{ marginTop: 12 }}>
              <Button
                data-testid="manual-confirm-delete-no"
                style={{ flex: 1 }}
                onClick={() => setConfirmDelete({ open: false, noteIds: [] })}
                disabled={actionBusy}
              >
                Cancel
              </Button>
              <Button
                data-testid="manual-confirm-delete-yes"
                variant="primary"
                style={{ flex: 1 }}
                onClick={() => void applyBulkDelete(confirmDelete.noteIds)}
                disabled={actionBusy}
              >
                Delete
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {tagModal.open ? (
        <div className="sheetBackdrop sheetBackdropTop" data-testid="manual-tag-modal" onClick={() => setTagModal({ open: false, noteIds: [] })} role="dialog" aria-modal="true">
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div style={{ fontWeight: 800, marginBottom: 8 }}>Add tag</div>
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
                Cancel
              </Button>
              <Button
                data-testid="manual-tag-apply"
                variant="primary"
                style={{ flex: 1 }}
                onClick={() => void applyBulkTag(tagModal.noteIds)}
                disabled={actionBusy || !normalizeTagName(tagValue)}
              >
                Apply
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      <ToastUndo
        open={toastOpen}
        message={toastMsg}
        onClose={() => setToastOpen(false)}
        disableUndo
      />
    </AppShell>
  );
}
