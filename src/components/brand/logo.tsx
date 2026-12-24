import Link from "next/link";
import { cn } from "@/lib/utils";

export function Logo({
  className,
  href = "/",
  showWord = true,
}: {
  className?: string;
  href?: string | null;
  showWord?: boolean;
}) {
  const content = (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span className="relative grid size-8 place-items-center rounded-xl brand-gradient shadow-lg shadow-brand/25">
        <svg viewBox="0 0 24 24" className="size-4 text-white" fill="none">
          <path
            d="M4 7.5A2.5 2.5 0 0 1 6.5 5h6A2.5 2.5 0 0 1 15 7.5v9A2.5 2.5 0 0 1 12.5 19h-6A2.5 2.5 0 0 1 4 16.5v-9Z"
            fill="currentColor"
            opacity="0.95"
          />
          <path
            d="M16.2 9.2l3.1-1.8c.5-.3 1.2.1 1.2.7v7.8c0 .6-.7 1-1.2.7l-3.1-1.8V9.2Z"
            fill="currentColor"
          />
        </svg>
      </span>
      {showWord && (
        <span className="text-[15px] font-semibold tracking-tight">
          live<span className="text-muted">.</span>internmate
        </span>
      )}
    </span>
  );

  if (!href) return content;
  return <Link href={href}>{content}</Link>;
}
