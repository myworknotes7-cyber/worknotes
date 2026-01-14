import React from "react";
import { Button, Card } from "../primitives";

export default function EmptyState(props: {
  title: string;
  hint?: string;
  actionLabel?: string;
  onAction?: () => void;
  disabled?: boolean;
}) {
  return (
    <Card style={{ padding: 12 }}>
      <div style={{ fontWeight: 800 }}>{props.title}</div>
      {props.hint ? (
        <div className="small muted" style={{ marginTop: 6 }}>
          {props.hint}
        </div>
      ) : null}
      {props.actionLabel && props.onAction ? (
        <Button style={{ marginTop: 10 }} onClick={props.onAction} disabled={props.disabled}>
          {props.actionLabel}
        </Button>
      ) : null}
    </Card>
  );
}
