import React from "react";
import { Button, Card } from "../primitives";

export default function ErrorState(props: {
  title?: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  disabled?: boolean;
}) {
  return (
    <Card style={{ padding: 12, border: "1px solid rgba(255,0,0,0.35)" }}>
      {props.title ? <div style={{ fontWeight: 800 }}>{props.title}</div> : null}
      <div className="small" style={{ marginTop: props.title ? 6 : 0 }}>
        {props.message}
      </div>
      {props.actionLabel && props.onAction ? (
        <Button style={{ marginTop: 10 }} onClick={props.onAction} disabled={props.disabled}>
          {props.actionLabel}
        </Button>
      ) : null}
    </Card>
  );
}
