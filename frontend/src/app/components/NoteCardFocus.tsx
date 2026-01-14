import { Note } from "../api/inbox";
import { Card } from "../../ui/primitives";

export default function NoteCardFocus(props: { note: Note }) {
  const n = props.note;

  return (
    <Card style={{ padding: 14 }}>
      <div className="small">
        {n.type.toUpperCase()} · {new Date(n.created_at).toLocaleString()}
      </div>

      <div style={{ marginTop: 10, fontSize: 15, fontWeight: 600, lineHeight: 1.35 }}>
        {n.text_preview || "(без текста)"}
      </div>

      {n.url ? (
        <a
          className="small"
          href={n.url}
          target="_blank"
          rel="noreferrer"
          style={{ display: "block", marginTop: 10, textDecoration: "underline" }}
        >
          {n.url}
        </a>
      ) : null}

      <div className="small" style={{ marginTop: 12 }}>
        Теги: {n.tags.length ? n.tags.join(" ") : "—"} · {n.is_pinned ? "Закреплено" : "Не закреплено"} · {n.status}
      </div>
    </Card>
  );
}
