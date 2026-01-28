import React from "react";
import { Card } from "../primitives";

export default function LoadingCard(props: { message?: string }) {
  return (
    <Card className="p-3">
      <div className="small muted">{props.message ?? "Загрузка..."}</div>
    </Card>
  );
}
