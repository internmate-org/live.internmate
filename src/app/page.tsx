import Link from "next/link";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { Logo } from "@/components/brand/logo";
import { buttonVariants } from "@/components/ui/button";
import { JoinByCode } from "@/components/meeting/join-by-code";
import {
  ClipboardCheck,
  Link2,
  MessageSquare,
  Radio,
  ShieldCheck,
  Zap,
} from "lucide-react";

const features = [
  {
    title: "Low-latency WebRTC",
    body: "Sub-300 ms video for interviews and small classes, on a managed low-latency SFU.",
    icon: Zap,
    tint: "text-violet-600 bg-violet-50 border-violet-100",
  },
  {
    title: "100-seat webinars",
    body: "The audience joins subscribe-only, so a placement drive never competes with the host's upload.",
    icon: Radio,
    tint: "text-sky-600 bg-sky-50 border-sky-100",
  },
  {
    title: "Host controls that matter",
    body: "Mute all, remove, lock the room, promote a speaker, end the session.",
    icon: ShieldCheck,
    tint: "text-emerald-600 bg-emerald-50 border-emerald-100",
  },
  {
    title: "Chat, Q&A, raise hand",
    body: "Realtime over data channels. Questions stay in a queue the host can work through.",
    icon: MessageSquare,
    tint: "text-amber-600 bg-amber-50 border-amber-100",
  },
  {
    title: "Attendance you can prove",
    body: "A join/leave record per participant, plus a live roster the host can act on.",
    icon: ClipboardCheck,
    tint: "text-rose-600 bg-rose-50 border-rose-100",
  },
  {
    title: "Guests need nothing",
    body: "Viewers join with a name and a link. No account, no app, no onboarding call.",
    icon: Link2,
    tint: "text-indigo-600 bg-indigo-50 border-indigo-100",
  },
];

export default async function Home() {
  const session = await auth.api.getSession({ headers: await headers() });

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden">
      {/* background */}
      <div className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -top-40 left-1/2 h-[520px] w-[900px] -translate-x-1/2 rounded-full bg-brand/10 blur-[140px]" />
        <div className="absolute bottom-0 right-0 h-[380px] w-[520px] rounded-full bg-emerald-500/10 blur-[120px]" />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#0c12200d_1px,transparent_1px),linear-gradient(to_bottom,#0c12200d_1px,transparent_1px)] bg-[size:56px_56px] [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_75%)]" />
      </div>

      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-5">
        <Logo />
        <nav className="flex items-center gap-2">
          {session ? (
            <Link href="/dashboard" className={buttonVariants({ size: "sm", className: "px-4" })}>
              Dashboard
            </Link>
          ) : (
            <>
              <Link
                href="/login"
                className={buttonVariants({ variant: "ghost", size: "sm", className: "px-4" })}
              >
                Sign in
              </Link>
              <Link
                href="/login?next=/dashboard"
                className={buttonVariants({ size: "sm", className: "px-4" })}
              >
                Get started
              </Link>
            </>
          )}
        </nav>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-6">
        <section className="flex flex-col items-center pt-16 pb-14 text-center sm:pt-24">
          <span className="mb-6 inline-flex items-center gap-2 rounded-full border border-line bg-surface/70 px-3 py-1 text-xs text-muted">
            <span className="size-1.5 rounded-full bg-emerald-400" />
            WebRTC · low latency · built for intern programs
          </span>

          <h1 className="max-w-3xl text-balance text-4xl font-semibold leading-[1.08] tracking-tight sm:text-6xl">
            Live sessions that feel like{" "}
            <span className="bg-gradient-to-r from-brand via-violet-600 to-emerald-600 bg-clip-text text-transparent">
              being in the room
            </span>
          </h1>

          <p className="mt-6 max-w-xl text-pretty text-base leading-relaxed text-muted sm:text-lg">
            Mock interviews, cohort classes and placement webinars — one link,
            no downloads, and a host panel that actually controls the room.
          </p>

          <div className="mt-9 flex w-full max-w-md flex-col items-stretch gap-3 sm:flex-row">
            <Link
              href={session ? "/dashboard/new" : "/login?next=/dashboard/new"}
              className={buttonVariants({ size: "lg", className: "flex-1" })}
            >
              Start a meeting
            </Link>
            <JoinByCode />
          </div>

          <div className="mt-14 grid w-full max-w-3xl grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["< 300 ms", "glass-to-glass"],
              ["100", "viewers per room"],
              ["0", "downloads"],
              ["1 link", "to join"],
            ].map(([big, small]) => (
              <div
                key={small}
                className="card-shadow rounded-xl border border-line bg-surface px-4 py-3 text-left"
              >
                <div className="text-lg font-semibold text-fg">{big}</div>
                <div className="text-xs text-muted">{small}</div>
              </div>
            ))}
          </div>
        </section>

        <section className="grid gap-3 pb-20 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((f) => (
            <div
              key={f.title}
              className="group card-shadow rounded-2xl border border-line bg-surface p-5 transition-colors hover:border-brand/40"
            >
              <div
                className={`mb-3 grid size-9 place-items-center rounded-lg border ${f.tint}`}
              >
                <f.icon className="size-4" strokeWidth={2} />
              </div>
              <h3 className="text-sm font-semibold text-fg">{f.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{f.body}</p>
            </div>
          ))}
        </section>
      </main>

      <footer className="border-t border-line/70">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-3 px-6 py-6 text-xs text-muted sm:flex-row">
          <span>© {new Date().getFullYear()} internmate · live.internmate</span>
          <span className="flex items-center gap-4">
            <Link href="/dashboard" className="hover:text-fg">Dashboard</Link>
            <Link href="/login" className="hover:text-fg">Sign in</Link>
          </span>
        </div>
      </footer>
    </div>
  );
}
