import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <Logo />
      <h1 className="mt-8 text-2xl font-semibold">Meeting not found</h1>
      <p className="mt-2 max-w-sm text-sm text-muted">
        That link is invalid or the meeting was deleted. Double-check the code with the host.
      </p>
      <Link href="/" className={buttonVariants({ className: "mt-6" })}>
        Back home
      </Link>
    </div>
  );
}
