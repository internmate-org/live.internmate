import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Plus, Video } from "lucide-react";
import { auth } from "@/lib/auth";
import { listMeetingsForHost, reconcileLiveMeetings } from "@/lib/meetings";
import { Logo } from "@/components/brand/logo";
import { buttonVariants } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { MeetingCard } from "@/components/meeting/meeting-card";
import { SignOutButton } from "@/components/auth/sign-out-button";

export default async function DashboardPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login?next=/dashboard");

  await reconcileLiveMeetings();
  const meetings = await listMeetingsForHost(session.user.id);
  const live = meetings.filter((m) => m.status === "live").length;
  const upcoming = meetings.filter((m) => m.status === "scheduled").length;

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-20 border-b border-line bg-bg/80 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5">
          <Logo />
          <div className="flex items-center gap-3">
            <div className="hidden items-center gap-2 sm:flex">
              <Avatar name={session.user.name || session.user.email} size={30} />
              <div className="leading-tight">
                <div className="text-xs font-medium">{session.user.name}</div>
                <div className="text-[10px] text-muted">{session.user.email}</div>
              </div>
            </div>
            <SignOutButton />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-5 py-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Your sessions</h1>
            <p className="mt-1 text-sm text-muted">
              {meetings.length} total · {live} live · {upcoming} scheduled
            </p>
          </div>
          <Link href="/dashboard/new" className={buttonVariants()}>
            <Plus className="size-4" /> New meeting
          </Link>
        </div>

        {meetings.length === 0 ? (
          <div className="mt-10 flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-surface px-6 py-16 text-center">
            <div className="grid size-12 place-items-center rounded-2xl border border-line bg-surface-2">
              <Video className="size-5 text-brand-2" />
            </div>
            <h2 className="mt-4 text-base font-semibold">No sessions yet</h2>
            <p className="mt-1 max-w-sm text-sm text-muted">
              Create your first meeting, share the link, and your audience joins in one click.
            </p>
            <Link href="/dashboard/new" className={buttonVariants({ className: "mt-5" })}>
              Create a meeting
            </Link>
          </div>
        ) : (
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {meetings.map((m) => (
              <MeetingCard key={m.id} meeting={m} />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
