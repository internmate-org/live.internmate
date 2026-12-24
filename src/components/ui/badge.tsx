import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
  {
    variants: {
      variant: {
        default: "border-line bg-surface-2 text-muted",
        live: "border-danger/30 bg-danger/10 text-red-700",
        success: "border-success/30 bg-success/10 text-emerald-700",
        brand: "border-brand/30 bg-brand/10 text-brand-2",
        warn: "border-warn/30 bg-warn/10 text-amber-700",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

export function Badge({
  className,
  variant,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
