import { useCallback } from "react";

import { ignoreAutoSort } from "../../../api/inbox";
import { addTag, removeTag } from "../../../api/tags";
import { archiveNote, deleteNote, restoreNote, unarchiveNote } from "../../../api/notes";

import type { BulkReport, PreviewItem } from "../utils/inboxUtils";
import { isSystemTag, normalizeTagName } from "../utils/inboxUtils";

type BulkFailure = { id: number; error: string };

type UseInboxBulkActionsArgs = {
  token: string;
  actionBusy: boolean;
  focusIds: number[];
  setActionBusy: (value: boolean) => void;
  setBulkReport: (value: BulkReport | null) => void;
  setSelected: React.Dispatch<React.SetStateAction<Record<number, true>>>;
  setSelectionBarHidden: (value: boolean) => void;
  setConfirmArchive: (value: { open: boolean; noteIds: number[] }) => void;
  setConfirmIgnore: (value: { open: boolean; noteIds: number[] }) => void;
  setConfirmDelete: (value: { open: boolean; noteIds: number[] }) => void;
  setTagModal: (value: { open: boolean; noteIds: number[] }) => void;
  setTagValue: (value: string) => void;
  setLocalTags: React.Dispatch<React.SetStateAction<Record<number, string[]>>>;
  setPreviewItems: React.Dispatch<React.SetStateAction<PreviewItem[]>>;
  showToast: (message: string, undo?: (() => Promise<void>) | null) => void;
  clearSelection: () => void;
  closeFocus: () => void;
  loadPreview: () => Promise<PreviewItem[]>;
  formatErrorMessage: (err: any, fallback: string) => string;
  triggerFocusShake: (ids: number[]) => void;
  triggerFocusPulse: (ids: number[]) => void;
  setPendingFocusAction: (type: string, ids: number[]) => void;
  clearPendingFocusAction: () => void;
  getTagValue: () => string;
  getConfirmArchiveIds: () => number[];
  getConfirmIgnoreIds: () => number[];
};

export default function useInboxBulkActions({
  token,
  actionBusy,
  focusIds,
  setActionBusy,
  setBulkReport,
  setSelected,
  setSelectionBarHidden,
  setConfirmArchive,
  setConfirmIgnore,
  setConfirmDelete,
  setTagModal,
  setTagValue,
  setLocalTags,
  setPreviewItems,
  showToast,
  clearSelection,
  closeFocus,
  loadPreview,
  formatErrorMessage,
  triggerFocusShake,
  triggerFocusPulse,
  setPendingFocusAction,
  clearPendingFocusAction,
  getTagValue,
  getConfirmArchiveIds,
  getConfirmIgnoreIds,
}: UseInboxBulkActionsArgs) {
  const runBulkOperation = useCallback(
    async (
      ids: number[],
      op: (id: number) => Promise<void>,
      errorFallback: string
    ): Promise<{ succeeded: number[]; failed: BulkFailure[] }> => {
      const queue = [...ids];
      const succeeded: number[] = [];
      const failed: BulkFailure[] = [];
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
    },
    [formatErrorMessage]
  );

  const applyBulkIgnore = useCallback(
    async (noteIds: number[]) => {
      if (!token || actionBusy || !noteIds.length) return;
      const focusActionType = focusIds.length > 1 ? "bulk-ignore" : "ignore";
      setPendingFocusAction(focusActionType, noteIds);
      setActionBusy(true);
      try {
        const targets = [...noteIds];
        const result = await runBulkOperation(
          targets,
          async (id) => {
            await ignoreAutoSort(token, { note_id: id, ignored: true });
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
              await ignoreAutoSort(token, { note_id: id, ignored: false });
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
    },
    [
      actionBusy,
      clearPendingFocusAction,
      clearSelection,
      focusIds.length,
      loadPreview,
      runBulkOperation,
      setActionBusy,
      setBulkReport,
      setPendingFocusAction,
      setSelected,
      setSelectionBarHidden,
      showToast,
      token,
      triggerFocusShake,
    ]
  );

  const applyBulkArchive = useCallback(
    async (noteIds: number[]) => {
      if (!token || actionBusy || !noteIds.length) return;
      const focusActionType = focusIds.length > 1 ? "bulk-archive" : "archive";
      setPendingFocusAction(focusActionType, noteIds);
      setActionBusy(true);
      try {
        const targets = [...noteIds];
        const result = await runBulkOperation(
          targets,
          (id) => archiveNote(token, id),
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
              await unarchiveNote(token, id);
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
    },
    [
      actionBusy,
      clearPendingFocusAction,
      clearSelection,
      focusIds.length,
      loadPreview,
      runBulkOperation,
      setActionBusy,
      setBulkReport,
      setPendingFocusAction,
      setSelected,
      setSelectionBarHidden,
      showToast,
      token,
      triggerFocusShake,
    ]
  );

  const confirmArchiveApply = useCallback(async () => {
    if (!token) return;
    const ids = getConfirmArchiveIds();
    if (!ids.length) return;
    setConfirmArchive({ open: false, noteIds: [] });
    await applyBulkArchive(ids);
  }, [applyBulkArchive, getConfirmArchiveIds, setConfirmArchive, token]);

  const confirmIgnoreApply = useCallback(async () => {
    if (!token) return;
    const ids = getConfirmIgnoreIds();
    if (!ids.length) return;
    setConfirmIgnore({ open: false, noteIds: [] });
    await applyBulkIgnore(ids);
  }, [applyBulkIgnore, getConfirmIgnoreIds, setConfirmIgnore, token]);

  const applyBulkDelete = useCallback(
    async (noteIds: number[]) => {
      if (!token || actionBusy || !noteIds.length) return;
      const inFocus = focusIds.length > 0;
      const focusActionType = focusIds.length > 1 ? "bulk-delete" : "delete";
      setPendingFocusAction(focusActionType, noteIds);
      setActionBusy(true);
      try {
        const targets = [...noteIds];
        const result = await runBulkOperation(
          targets,
          (id) => deleteNote(token, id),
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
              await restoreNote(token, id);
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
    },
    [
      actionBusy,
      clearPendingFocusAction,
      clearSelection,
      closeFocus,
      focusIds.length,
      loadPreview,
      runBulkOperation,
      setActionBusy,
      setBulkReport,
      setConfirmDelete,
      setPendingFocusAction,
      setSelected,
      setSelectionBarHidden,
      showToast,
      token,
      triggerFocusShake,
    ]
  );

  const applyBulkTag = useCallback(
    async (noteIds: number[]) => {
      const normalized = normalizeTagName(getTagValue());
      if (!token || actionBusy || !noteIds.length || !normalized) return;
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
            await addTag(token, id, normalized);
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
              await removeTag(token, id, normalized);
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
    },
    [
      actionBusy,
      clearPendingFocusAction,
      clearSelection,
      closeFocus,
      focusIds.length,
      getTagValue,
      loadPreview,
      runBulkOperation,
      setActionBusy,
      setBulkReport,
      setLocalTags,
      setPreviewItems,
      setSelected,
      setSelectionBarHidden,
      setTagModal,
      setTagValue,
      showToast,
      token,
      triggerFocusPulse,
      triggerFocusShake,
    ]
  );

  return {
    applyBulkIgnore,
    applyBulkArchive,
    applyBulkDelete,
    applyBulkTag,
    confirmArchiveApply,
    confirmIgnoreApply,
  };
}
