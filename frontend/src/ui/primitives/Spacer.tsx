import React from "react";

export function Spacer(props: { height: number }) {
  if (!props.height) return null;
  return <div className="w-full" style={{ height: props.height }} aria-hidden />;
}
