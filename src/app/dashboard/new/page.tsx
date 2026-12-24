import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { Logo } from "@/components/brand/logo";
import { CreateMeetingForm } from "@/components/meeting/create-meeting-form";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default async function NewMeetingPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login?next=/dashboard/new");

  return (
    <div className="min-h-dvh">
      <header className="border-b border-line">
        <div className="mx-auto flex h-16 w-full max-w-3xl items-center justify-between px-5">
          <Logo />
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-fg"
          >
            <ArrowLeft className="size-3.5" /> Back
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl px-5 py-8">
        <h1 className="text-2xl font-semibold tracking-tight">Create a meeting</h1>
        <p className="mt-1 text-sm text-muted">
          Set it up once. Share one link. Everyone joins from the browser.
        </p>
        <div className="mt-6">
          <CreateMeetingForm />
        </div>
      </main>
    </div>
  );
}
