import { useEffect, useMemo, useState } from "react";
import { Tag, listTags } from "../api/tags";
import { Button, Input } from "../../ui/primitives";

type Tab = "recent" | "all";

export default function TagPickerSheet(props: {
  open: boolean;
  token: string;
  recent: Tag[];
  onClose: () => void;
  onPick: (tagName: string) => void;
}) {
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<Tab>("recent");
  const [all, setAll] = useState<Tag[]>([]);
  const [allTotal, setAllTotal] = useState(0);
  const [allOffset, setAllOffset] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!props.open) return;
    if (tab !== "all") return;

    (async () => {
      setBusy(true);
      try {
        const res = await listTags(props.token, q, 30, 0);
        setAll(res.items);
        setAllTotal(res.total);
        setAllOffset(res.items.length);
      } finally {
        setBusy(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.open, tab]);

  async function reloadAll() {
    setBusy(true);
    try {
      const res = await listTags(props.token, q, 30, 0);
      setAll(res.items);
      setAllTotal(res.total);
      setAllOffset(res.items.length);
    } finally {
      setBusy(false);
    }
  }

  async function loadMore() {
    if (busy) return;
    if (allOffset >= allTotal) return;
    setBusy(true);
    try {
      const res = await listTags(props.token, q, 30, allOffset);
      setAll((prev) => [...prev, ...res.items]);
      setAllOffset(allOffset + res.items.length);
      setAllTotal(res.total);
    } finally {
      setBusy(false);
    }
  }

  const filteredRecent = useMemo(() => {
    const qq = q.trim().toLowerCase();
    if (!qq) return props.recent;
    return props.recent.filter((t) => t.name.toLowerCase().includes(qq));
  }, [q, props.recent]);

  if (!props.open) return null;

  const createName = q.trim() ? (q.trim().startsWith("#") ? q.trim() : `#${q.trim()}`) : "";

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/25 backdrop-blur-[10px]"
      onClick={props.onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full max-w-[560px] rounded-t-[18px] border border-[var(--border)] bg-[var(--surface)] p-[14px] pb-[calc(14px+env(safe-area-inset-bottom))] shadow-[var(--shadow)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ fontWeight: 800 }}>Тег</div>
          <Button
            variant="ghost"
            onClick={props.onClose}
            aria-label="Закрыть"
            className="h-9 w-10 justify-center px-0"
            style={{ border: "none", boxShadow: "none" }}
          >
            ✕
          </Button>
        </div>

        <div className="row" style={{ marginTop: 10 }}>
          <Button
            variant={tab === "recent" ? "primary" : "secondary"}
            style={{ flex: 1 }}
            onClick={() => setTab("recent")}
            disabled={busy}
          >
            Недавние
          </Button>
          <Button
            variant={tab === "all" ? "primary" : "secondary"}
            style={{ flex: 1 }}
            onClick={() => setTab("all")}
            disabled={busy}
          >
            Все
          </Button>
        </div>

        <div style={{ marginTop: 10 }}>
          <Input
            placeholder="Найти или создать тег…"
            value={q}
            onChange={(e) => setQ((e.target as HTMLInputElement).value)}
          />
        </div>

        {tab === "recent" ? (
          <>
            <div className="small" style={{ marginTop: 12 }}>
              Недавние
            </div>
            <div className="chips" style={{ marginTop: 8 }}>
              {filteredRecent.map((t) => (
                <button key={t.id} className="chip" onClick={() => props.onPick(t.name)}>
                  {t.name}
                </button>
              ))}
              {createName ? (
                <button className="chip" onClick={() => props.onPick(createName)}>
                  Создать {createName}
                </button>
              ) : null}
            </div>
          </>
        ) : (
          <>
            <div className="row" style={{ marginTop: 10, alignItems: "center" }}>
              <Button variant="secondary" style={{ flex: 1 }} onClick={reloadAll} disabled={busy}>
                Искать
              </Button>
              <div className="pill">Всего: {allTotal}</div>
            </div>

            <div className="chips" style={{ marginTop: 10 }}>
              {all.map((t) => (
                <button key={t.id} className="chip" onClick={() => props.onPick(t.name)}>
                  {t.name}
                </button>
              ))}
              {createName ? (
                <button className="chip" onClick={() => props.onPick(createName)}>
                  Создать {createName}
                </button>
              ) : null}
            </div>

            <div style={{ marginTop: 10 }}>
              <Button
                style={{ width: "100%", opacity: allOffset < allTotal ? 1 : 0.5 }}
                onClick={loadMore}
                disabled={busy || allOffset >= allTotal}
              >
                Загрузить ещё
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
