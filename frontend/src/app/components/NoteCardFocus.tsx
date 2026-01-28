import { Note } from "../api/inbox";
import { Card } from "../../ui/primitives";

export default function NoteCardFocus(props: { note: Note }) {
  const n = props.note;

  return (
    <Card className="p-[14px]">
      <div className="small">
        {n.type.toUpperCase()} · {new Date(n.created_at).toLocaleString()}
      </div>

      <div className="mt-2.5 text-[15px] font-semibold leading-[1.35]">
        {n.text_preview || "(без текста)"}
      </div>

      {n.url ? (
        <a
          className="small block mt-2.5 underline"
          href={n.url}
          target="_blank"
          rel="noreferrer"
        >
          {n.url}
        </a>
      ) : null}

      <div className="small mt-3">
        Теги: {n.tags.length ? n.tags.join(" ") : "—"} · {n.is_pinned ? "Закреплено" : "Не закреплено"} · {n.status}
      </div>
    </Card>
  );
}
