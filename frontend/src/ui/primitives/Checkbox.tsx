import * as React from "react";
import { cn } from "../utils/cn";

type CheckboxProps = React.InputHTMLAttributes<HTMLInputElement>;

export const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { className, ...props },
  ref
) {
  const base =
    "h-4 w-4 rounded border border-[var(--control-border)] bg-[var(--control-bg)] text-[var(--accent)] shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--control-border-focus)] disabled:cursor-not-allowed disabled:opacity-60";

  return (
    <input
      ref={ref}
      type="checkbox"
      className={cn(base, className)}
      {...props}
    />
  );
});
