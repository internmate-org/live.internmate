import { headers } from "next/headers";
import { notFound } from "next/navigation";
import Link from "next/link";
import { auth } from "@/lib/auth";
import { getMeetingByCode } from "@/lib/meetings";
import { Logo } from "@/components/brand/logo";
import { PreJoin } from "@/components/room/prejoin";
import { buttonVariants } from "@/components/ui/button";

export default async function JoinPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ as?: string }>;
}) {
  const { code } = await params;
  const { as } = await searchParams;
  const asGuest = as === "guest";
  const meeting = await getMeetingByCode(code);
  if (!meeting) notFound();

  const session = await auth.api.getSession({ headers: await headers() });
  const isHost = !asGuest && session?.user.id === meeting.hostId;

  if (meeting.status === "ended") {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
        <Logo />
        <h1 className="mt-8 text-2xl font-semibold">This session has ended</h1>
        <p className="mt-2 max-w-sm text-sm text-muted">
          {meeting.title} is no longer live. Ask the host for a recording or a new link.
        </p>
        <Link href="/" className={buttonVariants({ className: "mt-6" })}>
          Back home
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-dvh">
      <header className="border-b border-line">
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between px-5">
          <Logo />
          <span className="font-mono text-[11px] text-muted">{meeting.code}</span>
        </div>
      </header>

      <PreJoin
        meeting={{
          code: meeting.code,
          title: meeting.title,
          description: meeting.description,
          mode: meeting.mode,
          status: meeting.status,
          maxParticipants: meeting.maxParticipants,
          requireApproval: meeting.requireApproval,
          locked: meeting.locked,
        }}
        isHost={isHost}
        asGuest={asGuest}
        defaultName={asGuest ? "" : (session?.user.name ?? "")}
      />
    </div>
  );
}
