import { getTranslations } from "next-intl/server";
import { CalendarClock, Repeat } from "lucide-react";

import { daysBetween, formatDate, type CalendarDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import type { Locale } from "@/lib/i18n/config";
import type { ForecastEvent } from "@/lib/forecast/types";
import { cn } from "@/lib/utils";

/**
 * The next bills, soonest first.
 *
 * Amounts stay in ink rather than red. Every row here is an expense, so
 * colouring them all would make the colour meaningless — and would make the
 * list read as a wall of alarm when it is really just a schedule.
 */
export async function UpcomingBillsList({
  events,
  today,
  currency,
  locale,
  limit = 6,
}: {
  events: ForecastEvent[];
  today: CalendarDate;
  currency: string;
  locale: Locale;
  limit?: number;
}) {
  const t = await getTranslations("dashboard");
  const shown = events.slice(0, limit);

  if (shown.length === 0) {
    return (
      <p className="text-muted-foreground py-6 text-center text-sm">
        {t("noUpcomingBills")}
      </p>
    );
  }

  return (
    <ul className="stagger divide-border divide-y">
      {shown.map((event, index) => {
        const inDays = daysBetween(today, event.date);
        return (
          <li
            key={`${event.sourceId ?? event.label}-${event.date}-${index}`}
            className="flex items-center gap-3 py-3 first:pt-0 last:pb-0"
          >
            <span
              aria-hidden
              className={cn(
                "flex size-9 shrink-0 items-center justify-center rounded-lg",
                inDays <= 3 ? "bg-accent-wash text-primary" : "bg-muted text-muted-foreground",
              )}
            >
              {event.kind === "income" ? (
                <Repeat className="size-4" />
              ) : (
                <CalendarClock className="size-4" />
              )}
            </span>

            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{event.label}</p>
              <p className="text-muted-foreground text-xs">
                {inDays === 0
                  ? t("dueToday")
                  : inDays === 1
                    ? t("dueTomorrow")
                    : t("dueInDays", { days: inDays })}
                {" · "}
                {formatDate(event.date, locale)}
              </p>
            </div>

            <span
              className={cn(
                "tabular shrink-0 text-sm font-semibold",
                event.amountCents > 0 ? "text-positive" : "text-foreground",
              )}
            >
              {formatMoney(event.amountCents, currency, locale, {
                signDisplay: "always",
              })}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
