import React from "react";

export function Spacer(props: { height: number }) {
  if (!props.height) return null;
  return <div className={`h-[${props.height}px]`} aria-hidden />;
}
