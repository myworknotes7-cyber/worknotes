import * as React from "react";
import { cn } from "../utils/cn";

type RadioProps = React.InputHTMLAttributes<HTMLInputElement>;

export const Radio = React.forwardRef<HTMLInputElement, RadioProps>(function Radio(
  { className, ...props },
  ref
) {
  const base =
    "h-4 w-4 rounded-full border border-[var(--control-border)] bg-[var(--control-bg)] text-[var(--accent)] shadow-sm transition focus-visible:(outline-none border-[var(--control-border-focus)] shadow-[var(--ring-strong)]) disabled:cursor-not-allowed disabled:opacity-60";

  return <input ref={ref} type="radio" className={cn(base, className)} {...props} />;
});
