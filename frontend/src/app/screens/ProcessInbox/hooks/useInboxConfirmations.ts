import { useCallback, useState } from "react";
import type { ConfirmState, TagState } from "../utils/inboxUtils";

export default function useInboxConfirmations() {
  const [confirmDelete, setConfirmDelete] = useState<ConfirmState>({ open: false, noteIds: [] });
  const [confirmArchive, setConfirmArchive] = useState<ConfirmState>({ open: false, noteIds: [] });
  const [confirmIgnore, setConfirmIgnore] = useState<ConfirmState>({ open: false, noteIds: [] });
  const [tagModal, setTagModal] = useState<TagState>({ open: false, noteIds: [] });
  const [tagValue, setTagValue] = useState("");

  const openArchiveConfirm = useCallback((noteIds: number[]) => {
    if (!noteIds.length) return;
    setConfirmArchive({ open: true, noteIds });
  }, []);

  const closeConfirmDelete = useCallback(() => {
    setConfirmDelete({ open: false, noteIds: [] });
  }, []);

  const closeConfirmIgnore = useCallback(() => {
    setConfirmIgnore({ open: false, noteIds: [] });
  }, []);

  const closeConfirmArchive = useCallback(() => {
    setConfirmArchive({ open: false, noteIds: [] });
  }, []);

  const closeTagModal = useCallback(() => {
    setTagModal({ open: false, noteIds: [] });
  }, []);

  return {
    confirmDelete,
    confirmArchive,
    confirmIgnore,
    tagModal,
    tagValue,
    setConfirmDelete,
    setConfirmArchive,
    setConfirmIgnore,
    setTagModal,
    setTagValue,
    openArchiveConfirm,
    closeConfirmDelete,
    closeConfirmIgnore,
    closeConfirmArchive,
    closeTagModal,
  };
}
