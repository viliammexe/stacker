"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Info, TriangleAlert } from "lucide-react";

import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import type { Locale } from "@/lib/i18n/config";
import type { SafeToSpend } from "@/lib/forecast/types";
import { cn } from "@/lib/utils";

/**
 * The hero figure — the one number the dashboard leads with, and the whole
 * reason the app exists ("I always know what I can safely spend right now").
 *
 * Set in the UI sans at display size with proportional figures: `tabular-nums`
 * gives every digit the width of a zero, which looks visibly gappy at 48px+.
 * Tabular figures belong in the columns below, where things must line up.
 */
export function SafeToSpendCard({
  safeToSpend,
  locale,
}: {
  safeToSpend: SafeToSpend;
  locale: Locale;
}) {
  const t = useTranslations("dashboard");
  const negative = safeToSpend.amountCents < 0;
  const animated = useCountUp(safeToSpend.amountCents);

  return (
    <section
      className={cn(
        "animate-rise relative overflow-hidden rounded-xl border p-6 sm:p-8",
        negative ? "border-critical/35 bg-critical/[0.04]" : "bg-card",
      )}
    >
      {/* A wash of the accent behind the figure, so the hero reads as the
          brightest thing on the page without shouting. */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 -right-16 size-64 rounded-full opacity-[0.07]"
        style={{
          background: negative
            ? "radial-gradient(circle, var(--critical), transparent 70%)"
            : "radial-gradient(circle, var(--primary), transparent 70%)",
        }}
      />

      <div className="relative">
        <p className="text-muted-foreground text-sm font-medium">
          {t("safeToSpend")}
        </p>

        <p
          className={cn(
            "numeric-hero mt-2 text-[2.75rem] font-extrabold sm:text-6xl",
            negative ? "text-negative" : "text-foreground",
          )}
        >
          {formatMoney(animated, safeToSpend.currency, locale)}
        </p>

        <p className="text-muted-foreground mt-3 text-sm">
          {safeToSpend.horizonReason === "next_income"
            ? t("untilNextIncome", {
                date: formatDate(safeToSpend.horizonDate, locale),
              })
            : t("overNext30Days")}
        </p>

        <dl className="border-border mt-5 grid grid-cols-3 gap-3 border-t pt-4 text-sm">
          <Breakdown
            label={t("balance")}
            value={formatMoney(safeToSpend.balanceCents, safeToSpend.currency, locale)}
          />
          <Breakdown
            label={t("committed")}
            value={formatMoney(
              -safeToSpend.committedCents,
              safeToSpend.currency,
              locale,
            )}
          />
          <Breakdown
            label={t("buffer")}
            value={formatMoney(
              -safeToSpend.bufferCents,
              safeToSpend.currency,
              locale,
            )}
          />
        </dl>

        {negative && (
          <p className="text-negative mt-4 flex items-start gap-2 text-sm font-medium">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            {t("shortfall", {
              amount: formatMoney(
                Math.abs(safeToSpend.amountCents),
                safeToSpend.currency,
                locale,
              ),
            })}
          </p>
        )}

        {safeToSpend.isEstimate && (
          <p className="text-muted-foreground mt-4 flex items-start gap-2 text-xs">
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            {t("estimateHint")}
          </p>
        )}
      </div>
    </section>
  );
}

function Breakdown({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="tabular mt-0.5 font-medium">{value}</dd>
    </div>
  );
}

/**
 * Tween the hero figure when it *changes* — after editing the buffer, paying a
 * bill, importing a statement — so the number visibly moves rather than
 * teleporting.
 *
 * Deliberately not animated on first paint. The server already renders the
 * real figure, so counting up from zero would mean rendering a number we know
 * to be wrong and flashing it, for a page whose entire job is telling the
 * truth about money. The card's entrance animation covers arrival instead.
 *
 * `prefers-reduced-motion` is checked as a media query rather than left to the
 * CSS override, because this animates a *value*: shortening a duration would
 * still flicker digits at someone who asked for stillness.
 */
function useCountUp(target: number, durationMs = 650): number {
  const [value, setValue] = useState(target);
  const previous = useRef(target);

  useEffect(() => {
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reduced) {
      previous.current = target;
      setValue(target);
      return;
    }

    const from = previous.current;
    const delta = target - from;
    if (delta === 0) return;

    let frame = 0;
    const start = performance.now();

    const tick = (now: number) => {
      const progress = Math.min((now - start) / durationMs, 1);
      // Same easing curve as the CSS entrances, so everything decelerates alike.
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(Math.round(from + delta * eased));
      if (progress < 1) frame = requestAnimationFrame(tick);
      else previous.current = target;
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, durationMs]);

  return value;
}
