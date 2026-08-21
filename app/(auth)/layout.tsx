import { redirect } from "next/navigation";

import { getSession } from "@/lib/auth/session";

// Reads the session cookie to bounce already-signed-in visitors.
export const dynamic = "force-dynamic";

export default async function AuthLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // Already signed in? The login form has nothing to offer.
  const session = await getSession();
  if (session) redirect("/");

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">{children}</div>
    </main>
  );
}
