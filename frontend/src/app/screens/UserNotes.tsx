import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import AppShell from "../components/AppShell";
import { Button, Card, Input } from "../../ui/primitives";
import { File, FileText } from "lucide-react";
import {
  createUserFolder,
  deleteUserFolder,
  listUserFolders,
  renameUserFolder,
  type UserFolder,
} from "../api/userFolders";
import {
  createUserDoc,
  deleteUserDoc,
  listUserDocs,
  patchUserDoc,
  type UserDocListItem,
} from "../api/userDocs";

const SEARCH_DEBOUNCE_MS = 350;

type FolderFilter = "all" | "none" | number;

type ModalProps = {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
};

function Modal({ open, title, onClose, children }: ModalProps) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      style={{ background: "rgba(0,0,0,0.55)", zIndex: 1000 }}
      onClick={onClose}
    >
      <div onClick={(e) => e.stopPropagation()} style={{ width: "min(92vw, 520px)" }}>
        <Card className="p-4" style={{ background: "var(--surface)" }}>
          <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
            <div className="wn-title">{title}</div>
            <button className="btnGhost h-9 w-10 justify-center px-0" onClick={onClose}>
              ×
            </button>
          </div>
          <div className="mt-3">{children}</div>
        </Card>
      </div>
    </div>
  );
}

function formatUpdatedAt(value: string) {
  try {
    const dt = new Date(value);
    return dt.toLocaleString("ru-RU", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return value;
  }
}

export default function UserNotes(props: { token: string }) {
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const [folders, setFolders] = useState<UserFolder[]>([]);
  const [docs, setDocs] = useState<UserDocListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FolderFilter>("all");

  const [createNoteOpen, setCreateNoteOpen] = useState(false);
  const [createFolderOpen, setCreateFolderOpen] = useState(false);
  const [moveNoteId, setMoveNoteId] = useState<number | null>(null);
  const [renameNoteId, setRenameNoteId] = useState<number | null>(null);
  const [renameValue, setRenameValue] = useState("");

  const [noteTitle, setNoteTitle] = useState("");
  const [noteFormat, setNoteFormat] = useState<"md" | "txt">("md");
  const [noteFolder, setNoteFolder] = useState<FolderFilter>("none");
  const [folderName, setFolderName] = useState("");

  const folderOptions = useMemo(() => {
    return [
      { id: "none", name: "Без папки" },
      ...folders.map((f) => ({ id: f.id, name: f.name })),
    ];
  }, [folders]);

  async function refreshFolders() {
    const res = await listUserFolders(props.token);
    setFolders(res.items);
  }

  async function refreshDocs(currentFilter = filter, currentQuery = query) {
    setLoading(true);
    try {
      const folderParam =
        currentFilter === "all"
          ? undefined
          : currentFilter === "none"
            ? null
            : currentFilter;
      const res = await listUserDocs(props.token, {
        folder_id: folderParam,
        q: currentQuery.trim() || undefined,
        page: 1,
        page_size: 50,
      });
      setDocs(res.items);
      setTotal(res.total);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refreshFolders();
  }, [props.token]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      refreshDocs();
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [filter, query]);

  useEffect(() => {
    if (params.get("create") === "1") {
      setCreateNoteOpen(true);
      setParams((prev) => {
        const next = new URLSearchParams(prev);
        next.delete("create");
        return next;
      }, { replace: true });
    }
  }, [params, setParams]);

  async function handleCreateFolder() {
    if (!folderName.trim()) return;
    await createUserFolder(props.token, folderName.trim());
    setFolderName("");
    setCreateFolderOpen(false);
    await refreshFolders();
  }

  async function handleCreateNote() {
    const folder_id = noteFolder === "none" ? null : typeof noteFolder === "number" ? noteFolder : null;
    const res = await createUserDoc(props.token, {
      title: noteTitle.trim() || undefined,
      format: noteFormat,
      folder_id,
    });
    setCreateNoteOpen(false);
    setNoteTitle("");
    setNoteFormat("md");
    setNoteFolder("none");
    nav(`/docs/${res.id}`);
  }

  async function handleMoveNote(noteId: number, folderChoice: FolderFilter) {
    const folder_id = folderChoice === "none" ? null : typeof folderChoice === "number" ? folderChoice : null;
    await patchUserDoc(props.token, noteId, { folder_id });
    setMoveNoteId(null);
    await refreshDocs();
  }

  async function handleRenameNote(noteId: number) {
    if (!renameValue.trim()) return;
    await patchUserDoc(props.token, noteId, { title: renameValue.trim() });
    setRenameNoteId(null);
    setRenameValue("");
    await refreshDocs();
  }

  async function handleDeleteNote(noteId: number) {
    if (!window.confirm("Удалить заметку?")) return;
    await deleteUserDoc(props.token, noteId);
    await refreshDocs();
  }

  async function handleDeleteFolder(folderId: number) {
    if (!window.confirm("Удалить папку? Заметки останутся без папки.")) return;
    await deleteUserFolder(props.token, folderId);
    await refreshFolders();
    await refreshDocs();
  }

  return (
    <AppShell title="Мои заметки" back backFallback="/">
      <div className="flex flex-col gap-5" data-testid="user-notes-screen">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <Input
            placeholder="Поиск по заметкам…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="row" style={{ gap: 8 }}>
            <Button variant="secondary" onClick={() => setCreateFolderOpen(true)} data-testid="create-folder">
              Новая папка
            </Button>
            <Button variant="primary" onClick={() => setCreateNoteOpen(true)} data-testid="create-user-note">
              Новая заметка
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={`pill ${filter === "all" ? "pillAccent" : ""}`}
            data-testid="folder-chip-all"
            onClick={() => setFilter("all")}
          >
            Все
          </button>
          <button
            type="button"
            className={`pill ${filter === "none" ? "pillAccent" : ""}`}
            data-testid="folder-chip-none"
            onClick={() => setFilter("none")}
          >
            Без папки
          </button>
          {folders.map((folder) => (
            <button
              key={folder.id}
              type="button"
              className={`pill ${filter === folder.id ? "pillAccent" : ""}`}
              data-testid={`folder-chip-${folder.id}`}
              onClick={() => setFilter(folder.id)}
            >
              {folder.name}
            </button>
          ))}
        </div>

        <Card className="p-3">
          <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
            <div className="wn-title">Заметки</div>
            <div className="wn-muted text-xs">{total} шт.</div>
          </div>

          <div className="mt-3 flex flex-col gap-2">
            {loading ? (
              <div className="small muted">Загрузка…</div>
            ) : docs.length ? (
              docs.map((doc) => (
                <div
                  key={doc.id}
                  className="wn-row px-3 py-2"
                  data-testid={`note-row-${doc.id}`}
                >
                  <button
                    className="flex-1 text-left"
                    onClick={() => nav(`/docs/${doc.id}`)}
                    style={{ background: "transparent", border: "none", padding: 0 }}
                  >
                    <div className="row" style={{ gap: 10, alignItems: "center" }}>
                      <div className="fileIcon" style={{ width: 28, height: 28 }}>
                        {doc.mime === "text/markdown" ? (
                          <FileText size={16} strokeWidth={1.6} className="text-[var(--muted)]" />
                        ) : (
                          <File size={16} strokeWidth={1.6} className="text-[var(--muted)]" />
                        )}
                      </div>
                      <div className="col" style={{ gap: 2 }}>
                        <div className="text-sm font-medium">{doc.title}</div>
                        <div className="text-xs text-[var(--muted2)]">
                          {doc.mime === "text/markdown" ? "Markdown" : "Text"} · {formatUpdatedAt(doc.updated_at)}
                        </div>
                      </div>
                    </div>
                  </button>
                  <div className="row" style={{ gap: 6 }}>
                    <button
                      className="btnGhost h-9 px-3"
                      data-testid={`move-note-${doc.id}`}
                      onClick={() => setMoveNoteId(doc.id)}
                    >
                      Переместить
                    </button>
                    <button
                      className="btnGhost h-9 px-3"
                      onClick={() => {
                        setRenameNoteId(doc.id);
                        setRenameValue(doc.title);
                      }}
                    >
                      Переименовать
                    </button>
                    <button
                      className="btnDanger h-9 px-3"
                      data-testid={`delete-note-${doc.id}`}
                      onClick={() => handleDeleteNote(doc.id)}
                    >
                      Удалить
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="rounded-lg border border-white/10 p-4 text-sm text-white/50">
                Пока нет заметок.
              </div>
            )}
          </div>
        </Card>

        {folders.length ? (
          <Card className="p-3">
            <div className="wn-title">Папки</div>
            <div className="mt-3 flex flex-col gap-2">
              {folders.map((folder) => (
                <div key={folder.id} className="wn-row px-3 py-2">
                  <div className="text-sm font-medium">{folder.name}</div>
                  <div className="row" style={{ gap: 6 }}>
                    <button
                      className="btnGhost h-9 px-3"
                      onClick={() => {
                        const nextName = window.prompt("Новое имя папки", folder.name);
                        if (nextName && nextName.trim()) {
                          renameUserFolder(props.token, folder.id, nextName.trim()).then(refreshFolders);
                        }
                      }}
                    >
                      Переименовать
                    </button>
                    <button
                      className="btnDanger h-9 px-3"
                      onClick={() => handleDeleteFolder(folder.id)}
                    >
                      Удалить
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        ) : null}
      </div>

      <Modal open={createFolderOpen} title="Новая папка" onClose={() => setCreateFolderOpen(false)}>
        <div className="col" style={{ gap: 12 }}>
          <Input
            placeholder="Название папки"
            value={folderName}
            onChange={(e) => setFolderName(e.target.value)}
          />
          <div className="row" style={{ gap: 8, justifyContent: "flex-end" }}>
            <Button variant="ghost" onClick={() => setCreateFolderOpen(false)}>Отмена</Button>
            <Button variant="primary" onClick={handleCreateFolder}>Создать</Button>
          </div>
        </div>
      </Modal>

      <Modal open={createNoteOpen} title="Новая заметка" onClose={() => setCreateNoteOpen(false)}>
        <div className="col" style={{ gap: 12 }}>
          <Input
            placeholder="Название (необязательно)"
            value={noteTitle}
            onChange={(e) => setNoteTitle(e.target.value)}
          />
          <div className="row" style={{ gap: 8 }}>
            <label className="row text-sm" style={{ gap: 6, alignItems: "center" }}>
              <input
                type="radio"
                name="note-format"
                checked={noteFormat === "md"}
                onChange={() => setNoteFormat("md")}
              />
              Markdown
            </label>
            <label className="row text-sm" style={{ gap: 6, alignItems: "center" }}>
              <input
                type="radio"
                name="note-format"
                checked={noteFormat === "txt"}
                onChange={() => setNoteFormat("txt")}
              />
              Text
            </label>
          </div>
          <div className="col" style={{ gap: 6 }}>
            <div className="text-xs uppercase tracking-widest text-[var(--muted2)]">Папка</div>
            <div className="flex flex-wrap gap-2">
              {folderOptions.map((opt) => (
                <button
                  key={String(opt.id)}
                  type="button"
                  className={`pill ${noteFolder === opt.id ? "pillAccent" : ""}`}
                  data-testid={`folder-option-${opt.id}`}
                  onClick={() => setNoteFolder(opt.id === "none" ? "none" : (opt.id as number))}
                >
                  {opt.name}
                </button>
              ))}
            </div>
          </div>
          <div className="row" style={{ gap: 8, justifyContent: "flex-end" }}>
            <Button variant="ghost" onClick={() => setCreateNoteOpen(false)}>Отмена</Button>
            <Button variant="primary" onClick={handleCreateNote}>Создать</Button>
          </div>
        </div>
      </Modal>

      <Modal open={moveNoteId !== null} title="Переместить заметку" onClose={() => setMoveNoteId(null)}>
        <div className="col" style={{ gap: 10 }}>
          {folderOptions.map((opt) => (
            <button
              key={String(opt.id)}
              type="button"
              className="btnSecondary w-full h-10 justify-start"
              data-testid={`move-option-${opt.id}`}
              onClick={() => moveNoteId && handleMoveNote(moveNoteId, opt.id === "none" ? "none" : (opt.id as number))}
            >
              {opt.name}
            </button>
          ))}
        </div>
      </Modal>

      <Modal open={renameNoteId !== null} title="Переименовать" onClose={() => setRenameNoteId(null)}>
        <div className="col" style={{ gap: 12 }}>
          <Input value={renameValue} onChange={(e) => setRenameValue(e.target.value)} />
          <div className="row" style={{ gap: 8, justifyContent: "flex-end" }}>
            <Button variant="ghost" onClick={() => setRenameNoteId(null)}>Отмена</Button>
            <Button variant="primary" onClick={() => renameNoteId && handleRenameNote(renameNoteId)}>Сохранить</Button>
          </div>
        </div>
      </Modal>
    </AppShell>
  );
}
