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
    <Card className="p-3">
      <div className="font-semibold">{props.title}</div>
      {props.hint ? (
        <div className="small muted mt-1.5">
          {props.hint}
        </div>
      ) : null}
      {props.actionLabel && props.onAction ? (
        <Button className="mt-2.5" onClick={props.onAction} disabled={props.disabled}>
          {props.actionLabel}
        </Button>
      ) : null}
    </Card>
  );
}
