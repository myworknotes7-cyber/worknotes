import * as React from "react";
import { cn } from "../utils/cn";

type CardProps = React.HTMLAttributes<HTMLDivElement>;

export function Card({ className, style, ...props }: CardProps) {
  return (
    <div
      className={cn(
        "rounded-2xl bg-white border border-black/10 shadow-sm",
        className
      )}
      style={{ color: "var(--fg, #111)", ...style }}
      {...props}
    />
  );
}
