"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { Monitor, Moon, Sun } from "lucide-react";

import { setTheme } from "@/app/actions/theme";
import { THEMES, type Theme } from "@/lib/theme";
import { cn } from "@/lib/utils";

const ICONS: Record<Theme, typeof Sun> = {
  system: Monitor,
  light: Sun,
  dark: Moon,
};

export function ThemeSwitcher({ current }: { current: Theme }) {
  const t = useTranslations("settings");
  const [pending, startTransition] = useTransition();

  return (
    <div
      role="group"
      aria-label={t("theme")}
      className={cn(
        "bg-muted inline-flex rounded-lg p-1",
        pending && "pointer-events-none opacity-60",
      )}
    >
      {THEMES.map((theme) => {
        const Icon = ICONS[theme];
        const selected = theme === current;
        return (
          <button
            key={theme}
            type="button"
            aria-pressed={selected}
            disabled={selected || pending}
            onClick={() => startTransition(() => setTheme(theme))}
            className={cn(
              "flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
              "outline-none focus-visible:ring-[3px] focus-visible:ring-ring/55",
              selected
                ? "bg-card text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground cursor-pointer",
            )}
          >
            <Icon className="size-4" aria-hidden />
            {t(`themes.${theme}`)}
          </button>
        );
      })}
    </div>
  );
}
