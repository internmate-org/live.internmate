import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { Logo } from "@/components/brand/logo";
import { LoginForm } from "@/components/auth/login-form";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const session = await auth.api.getSession({ headers: await headers() });
  const { next, error } = await searchParams;
  if (session) redirect(next && next.startsWith("/") ? next : "/dashboard");

  // Read at request time from the Worker's vars/secrets, so the button only
  // appears once both halves of the Google credential are actually set.
  const googleEnabled = Boolean(
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET,
  );

  return (
    <div className="relative flex min-h-dvh items-center justify-center px-6 py-12">
      <div className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute left-1/2 top-0 h-[420px] w-[720px] -translate-x-1/2 rounded-full bg-brand/10 blur-[130px]" />
      </div>

      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <Logo />
        </div>
        <LoginForm next={next} googleEnabled={googleEnabled} initialError={error} />
        <p className="mt-6 text-center text-xs text-muted">
          Viewers don&apos;t need an account — they join with a link.
        </p>
      </div>
    </div>
  );
}
