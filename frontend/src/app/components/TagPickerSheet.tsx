import { useEffect, useMemo, useState } from "react";
import { Tag, listTags } from "../api/tags";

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
    // initial load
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
      setAll(prev => [...prev, ...res.items]);
      setAllOffset(allOffset + res.items.length);
      setAllTotal(res.total);
    } finally {
      setBusy(false);
    }
  }

  const filteredRecent = useMemo(() => {
    const qq = q.trim().toLowerCase();
    if (!qq) return props.recent;
    return props.recent.filter(t => t.name.toLowerCase().includes(qq));
  }, [q, props.recent]);

  if (!props.open) return null;

  const createName = q.trim()
    ? (q.trim().startsWith("#") ? q.trim() : `#${q.trim()}`)
    : "";

  return (
    <div className="sheetBackdrop" onClick={props.onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div style={{ fontWeight: 700, marginBottom: 10 }}>Тег</div>

        <div className="row">
          <button className="btn" style={{ flex: 1, opacity: tab==="recent" ? 1 : 0.6 }} onClick={() => setTab("recent")}>Недавние</button>
          <button className="btn" style={{ flex: 1, opacity: tab==="all" ? 1 : 0.6 }} onClick={() => setTab("all")}>Все</button>
        </div>

        <div style={{ marginTop: 10 }}>
          <input className="input" placeholder="Найти или создать тег…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>

        {tab === "recent" ? (
          <>
            <div className="small" style={{ marginTop: 12 }}>Недавние</div>
            <div className="chips" style={{ marginTop: 8 }}>
              {filteredRecent.map(t => (
                <button key={t.id} className="chip" onClick={() => props.onPick(t.name)}>{t.name}</button>
              ))}
              {createName ? (
                <button className="chip" onClick={() => props.onPick(createName)}>Создать {createName}</button>
              ) : null}
            </div>
          </>
        ) : (
          <>
            <div className="row" style={{ marginTop: 10 }}>
              <button className="btn" style={{ flex: 1 }} onClick={reloadAll} disabled={busy}>Искать</button>
              <div className="pill">Всего: {allTotal}</div>
            </div>
            <div className="chips" style={{ marginTop: 10 }}>
              {all.map(t => (
                <button key={t.id} className="chip" onClick={() => props.onPick(t.name)}>{t.name}</button>
              ))}
              {createName ? (
                <button className="chip" onClick={() => props.onPick(createName)}>Создать {createName}</button>
              ) : null}
            </div>
            <div style={{ marginTop: 10 }}>
              <button className="btn" style={{ width: "100%", opacity: allOffset < allTotal ? 1 : 0.5 }} onClick={loadMore} disabled={busy || allOffset >= allTotal}>
                Загрузить ещё
              </button>
            </div>
          </>
        )}

        <div className="row" style={{ marginTop: 14 }}>
          <button className="btn" style={{ flex: 1 }} onClick={props.onClose}>Закрыть</button>
        </div>
      </div>
    </div>
  );
}
