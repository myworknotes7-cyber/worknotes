import * as React from "react";
import { cn } from "../utils/cn";

type SelectProps = React.SelectHTMLAttributes<HTMLSelectElement>;

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { className, ...props },
  ref
) {
  const base = "input h-11 appearance-none";

  return <select ref={ref} className={cn(base, className)} {...props} />;
});
