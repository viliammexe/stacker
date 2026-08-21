"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  ArrowLeftRight,
  LayoutDashboard,
  LogOut,
  Receipt,
  Settings,
  Wallet,
} from "lucide-react";

import { authClient } from "@/lib/auth/client";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/", key: "dashboard", icon: LayoutDashboard },
  { href: "/transactions", key: "transactions", icon: ArrowLeftRight },
  { href: "/bills", key: "bills", icon: Receipt },
  { href: "/accounts", key: "accounts", icon: Wallet },
  { href: "/settings", key: "settings", icon: Settings },
] as const;

/**
 * Top bar on desktop, bottom tab bar on phones — the app is installed to a
 * home screen, so the primary nav belongs within thumb reach.
 */
export function AppNav({ email }: { email: string }) {
  const t = useTranslations("nav");
  const pathname = usePathname();
  const router = useRouter();

  function isActive(href: string) {
    return href === "/" ? pathname === "/" : pathname.startsWith(href);
  }

  async function handleSignOut() {
    await authClient.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <>
      <header className="bg-background/80 sticky top-0 z-20 border-b backdrop-blur">
        <div className="mx-auto flex w-full max-w-5xl items-center gap-6 px-4 py-3">
          <Link href="/" className="font-semibold tracking-tight">
            Stacker
          </Link>

          <nav className="hidden flex-1 items-center gap-1 md:flex">
            {ITEMS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive(item.href) ? "page" : undefined}
                className={cn(
                  "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                  isActive(item.href)
                    ? "bg-secondary text-secondary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {t(item.key)}
              </Link>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-3 md:ml-0">
            <span className="text-muted-foreground hidden text-sm lg:inline">
              {email}
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleSignOut}
              aria-label={t("signOut")}
            >
              <LogOut aria-hidden />
              <span className="sr-only md:not-sr-only">{t("signOut")}</span>
            </Button>
          </div>
        </div>
      </header>

      <nav
        className="bg-background/95 fixed inset-x-0 bottom-0 z-20 border-t backdrop-blur md:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <ul className="flex">
          {ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <li key={item.href} className="flex-1">
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex flex-col items-center gap-1 py-2 text-[11px] font-medium transition-colors",
                    active ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  <Icon className="size-5" aria-hidden />
                  {t(item.key)}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
