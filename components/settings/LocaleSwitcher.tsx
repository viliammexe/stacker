"use client";

import { useTransition } from "react";
import { useLocale } from "next-intl";

import { setLocale } from "@/app/actions/locale";
import { LOCALES, LOCALE_LABELS, type Locale } from "@/lib/i18n/config";
import { cn } from "@/lib/utils";

/**
 * EN/SK toggle. Two locales, so a segmented control beats a dropdown — one tap
 * instead of open-then-pick, which matters on a phone.
 */
export function LocaleSwitcher({
  variant = "default",
}: {
  variant?: "default" | "compact";
}) {
  const active = useLocale() as Locale;
  const [pending, startTransition] = useTransition();

  return (
    <div
      role="group"
      aria-label={LOCALE_LABELS[active]}
      className={cn(
        "bg-muted inline-flex rounded-lg p-1",
        pending && "pointer-events-none opacity-60",
      )}
    >
      {LOCALES.map((locale) => {
        const selected = locale === active;
        return (
          <button
            key={locale}
            type="button"
            aria-pressed={selected}
            disabled={selected || pending}
            onClick={() => startTransition(() => setLocale(locale))}
            className={cn(
              "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
              "focus-visible:ring-ring/50 outline-none focus-visible:ring-[3px]",
              selected
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground cursor-pointer",
            )}
          >
            {variant === "compact" ? locale.toUpperCase() : LOCALE_LABELS[locale]}
          </button>
        );
      })}
    </div>
  );
}
