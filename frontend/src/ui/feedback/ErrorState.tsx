import React from "react";
import { Button, Card } from "../primitives";

export default function ErrorState(props: {
  title?: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  disabled?: boolean;
  actionTestId?: string;
}) {
  return (
    <Card className="p-3 border border-red-500/35" data-testid="error-state">
      {props.title ? <div className="font-semibold">{props.title}</div> : null}
      <div className={`small ${props.title ? "mt-1.5" : ""}`.trim()}>{props.message}</div>
      {props.actionLabel && props.onAction ? (
        <Button
          className="mt-2.5"
          onClick={props.onAction}
          disabled={props.disabled}
          data-testid={props.actionTestId || "error-retry"}
        >
          {props.actionLabel}
        </Button>
      ) : null}
    </Card>
  );
}
