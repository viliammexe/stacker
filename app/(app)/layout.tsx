import { requireSession } from "@/lib/auth/session";
import { AppNav } from "@/components/nav/AppNav";

// Every page here is scoped to the signed-in user and reads D1 per request, so
// there is nothing to prerender. Stated explicitly so a future page that
// happens to use no dynamic API is not silently frozen into the build.
export const dynamic = "force-dynamic";

/**
 * Authenticated shell. Every route in this group is behind the session guard,
 * so individual pages never re-check auth — they call `requireUserId()` only
 * to scope their queries (PLAN.md §15).
 */
export default async function AppLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const session = await requireSession();

  return (
    <div className="flex min-h-dvh flex-col">
      <AppNav email={session.user.email} />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 pb-24 md:pb-6">
        {children}
      </main>
    </div>
  );
}
