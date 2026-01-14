import React from "react";
import { Card } from "../primitives";

export default function LoadingCard(props: { message?: string }) {
  return (
    <Card style={{ padding: 12 }}>
      <div className="small muted">{props.message ?? "Загрузка..."}</div>
    </Card>
  );
}
