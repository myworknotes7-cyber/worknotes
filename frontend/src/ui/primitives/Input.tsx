import * as React from "react";
import { cn } from "../utils/cn";

type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

export const Input = React.forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, ...props },
  ref
) {
  return (
    <input
      ref={ref}
      className={cn(
        "h-11 w-full rounded-xl bg-white border border-black/10 px-3 text-sm " +
          "placeholder:text-black/40 shadow-sm " +
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/10",
        className
      )}
      {...props}
    />
  );
});
