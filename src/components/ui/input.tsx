import * as React from "react";
import { cn } from "@/lib/utils";

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      "flex h-10 w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-fg shadow-[0_1px_2px_rgba(16,24,40,0.04)] placeholder:text-muted/60 outline-none transition hover:border-line/80 focus:border-brand/60 focus:ring-4 focus:ring-brand/10 disabled:bg-surface-2 disabled:opacity-60",
      className,
    )}
    {...props}
  />
));
Input.displayName = "Input";
