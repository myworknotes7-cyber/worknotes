import * as React from "react";
import { cn } from "../utils/cn";

type CardProps = React.HTMLAttributes<HTMLDivElement>;

export function Card({ className, style, ...props }: CardProps) {
  return (
    <div
      className={cn("card", className)}
      style={style}
      {...props}
    />
  );
}
