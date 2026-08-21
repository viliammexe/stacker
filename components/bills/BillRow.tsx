"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Check, Pause, Play } from "lucide-react";

import { markBillPaid, setBillStatus } from "@/app/actions/bills";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { daysBetween, formatDate, type CalendarDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import type { Locale } from "@/lib/i18n/config";
import { cn } from "@/lib/utils";

type BillView = {
  id: string;
  name: string;
  amountCents: number;
  currency: string;
  cadence: "monthly" | "quarterly" | "yearly" | "once";
  nextDue: CalendarDate;
  status: "active" | "paused" | "archived";
  autopay: boolean;
};

export function BillRow({
  bill,
  today,
  timezone,
  locale,
}: {
  bill: BillView;
  today: CalendarDate;
  timezone: string;
  locale: Locale;
}) {
  const t = useTranslations("bills");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [justPaid, setJustPaid] = useState(false);

  const inDays = daysBetween(today, bill.nextDue);
  const overdue = inDays < 0 && bill.status === "active";
  const paused = bill.status === "paused";

  function run(action: () => Promise<unknown>, markPaid = false) {
    startTransition(async () => {
      await action();
      if (markPaid) {
        setJustPaid(true);
        // Long enough to register as feedback, short enough not to linger.
        setTimeout(() => setJustPaid(false), 1400);
      }
      router.refresh();
    });
  }

  return (
    <Card
      className={cn(
        "py-4 transition-[opacity,border-color] duration-200",
        paused && "opacity-55",
        overdue && "border-critical/40",
        justPaid && "border-primary/50",
      )}
    >
      <CardContent className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 truncate font-medium">
            {bill.name}
            {bill.autopay && (
              <span className="bg-muted text-muted-foreground rounded px-1.5 py-0.5 text-[10px] font-medium tracking-wide uppercase">
                {t("autopayShort")}
              </span>
            )}
          </p>
          <p
            className={cn(
              "text-xs",
              overdue ? "text-critical font-medium" : "text-muted-foreground",
            )}
          >
            {overdue
              ? t("overdueBy", { days: Math.abs(inDays) })
              : paused
                ? t("paused")
                : inDays === 0
                  ? t("dueToday")
                  : t("dueInDays", { days: inDays })}
            {" · "}
            {formatDate(bill.nextDue, locale)} · {t(`cadences.${bill.cadence}`)}
          </p>
        </div>

        <p className="tabular shrink-0 font-semibold">
          {formatMoney(bill.amountCents, bill.currency, locale)}
        </p>

        <div className="flex shrink-0 gap-1">
          <Button
            size="sm"
            variant={justPaid ? "default" : "outline"}
            disabled={pending || paused}
            onClick={() => run(() => markBillPaid(bill.id, timezone), true)}
          >
            <Check aria-hidden />
            {justPaid ? t("paid") : t("markPaid")}
          </Button>
          <Button
            size="icon"
            variant="ghost"
            disabled={pending}
            aria-label={paused ? t("resume") : t("pause")}
            onClick={() =>
              run(() => setBillStatus(bill.id, paused ? "active" : "paused"))
            }
          >
            {paused ? <Play aria-hidden /> : <Pause aria-hidden />}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
