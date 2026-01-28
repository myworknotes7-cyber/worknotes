import React from "react";

export function Spacer(props: { height: number }) {
  if (!props.height) return null;
  return <div style={{ height: props.height }} />;
}
