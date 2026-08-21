import Link from "next/link";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowRight, TrendingDown, Wallet } from "lucide-react";

import { requireSession } from "@/lib/auth/session";
import { getDashboardData } from "@/lib/queries/dashboard";
import { ForecastChart } from "@/components/forecast/ForecastChart";
import { SafeToSpendCard } from "@/components/forecast/SafeToSpendCard";
import { UpcomingBillsList } from "@/components/forecast/UpcomingBillsList";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { daysBetween, formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import type { Locale } from "@/lib/i18n/config";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("dashboard");
  return { title: t("title") };
}

export default async function DashboardPage() {
  const session = await requireSession();
  const t = await getTranslations("dashboard");
  const locale = (await getLocale()) as Locale;

  const user = session.user as typeof session.user & {
    timezone?: string;
    currencyPrimary?: string;
  };

  const data = await getDashboardData({
    timezone: user.timezone ?? "Europe/Bratislava",
    currency: user.currencyPrimary ?? "EUR",
  });

  if (!data.hasAnyData) {
    return <EmptyState />;
  }

  const { forecast, safeToSpend } = data;
  const breachIn = forecast.firstBreachDate
    ? daysBetween(forecast.today, forecast.firstBreachDate)
    : null;

  return (
    <div className="space-y-5">
      <SafeToSpendCard safeToSpend={safeToSpend} locale={locale} />

      {/* The warning sits above the chart, in words. A red tint on a line is
          not a message someone can act on. */}
      {forecast.firstBreachDate && (
        <div className="animate-rise border-critical/35 bg-critical/[0.05] flex items-start gap-3 rounded-xl border p-4">
          <TrendingDown
            className="text-critical mt-0.5 size-4 shrink-0"
            aria-hidden
          />
          <p className="text-sm">
            {t("breachWarning", {
              days: breachIn ?? 0,
              date: formatDate(forecast.firstBreachDate, locale),
              amount: formatMoney(
                forecast.minBalanceCents,
                data.currency,
                locale,
              ),
            })}
          </p>
        </div>
      )}

      <Card className="animate-rise">
        <CardHeader className="flex-row items-baseline justify-between gap-4">
          <div>
            <CardTitle>
              {t("forecastTitle", { days: forecast.horizonDays })}
            </CardTitle>
            <p className="text-muted-foreground mt-1 text-sm">
              {t("forecastSubtitle", {
                amount: formatMoney(
                  forecast.minBalanceCents,
                  data.currency,
                  locale,
                ),
                date: formatDate(forecast.minBalanceDate, locale),
              })}
            </p>
          </div>
        </CardHeader>
        <CardContent className="pr-4 pl-1">
          <ForecastChart
            dailyBalances={forecast.dailyBalances}
            bufferCents={forecast.bufferCents}
            currency={data.currency}
            locale={locale}
          />
        </CardContent>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="animate-rise">
          <CardHeader>
            <CardTitle>{t("upcomingBills")}</CardTitle>
          </CardHeader>
          <CardContent>
            <UpcomingBillsList
              events={[...forecast.upcomingBills, ...forecast.expectedIncome].sort(
                (a, b) => a.date.localeCompare(b.date),
              )}
              today={forecast.today}
              currency={data.currency}
              locale={locale}
            />
          </CardContent>
        </Card>

        <Card className="animate-rise">
          <CardHeader>
            <CardTitle>{t("totalBalance")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="numeric-hero text-3xl font-bold">
              {formatMoney(
                forecast.currentBalanceCents,
                data.currency,
                locale,
              )}
            </p>
            <p className="text-muted-foreground text-sm">
              {t("acrossAccounts", { count: data.accountCount })}
            </p>

            {forecast.detectedIncome ? (
              <p className="text-muted-foreground border-border border-t pt-4 text-sm">
                {t("incomeDetected", {
                  amount: formatMoney(
                    forecast.detectedIncome.amountCents,
                    data.currency,
                    locale,
                  ),
                  day: forecast.detectedIncome.dayOfMonth,
                })}
              </p>
            ) : (
              <p className="text-muted-foreground border-border border-t pt-4 text-sm">
                {t("noIncomeDetected")}
              </p>
            )}

            <Button asChild variant="outline" size="sm">
              <Link href="/accounts">
                {t("manageAccounts")}
                <ArrowRight aria-hidden />
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

async function EmptyState() {
  const t = await getTranslations("dashboard");

  return (
    <div className="animate-settle mx-auto max-w-lg py-10 text-center">
      <span
        aria-hidden
        className="bg-accent-wash text-primary mx-auto flex size-14 items-center justify-center rounded-2xl"
      >
        <Wallet className="size-7" />
      </span>
      <h1 className="mt-5 text-2xl font-bold tracking-tight">
        {t("emptyTitle")}
      </h1>
      <p className="text-muted-foreground mx-auto mt-2 max-w-sm text-sm">
        {t("emptyBody")}
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Button asChild>
          <Link href="/accounts/new">{t("addAccount")}</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/bills/new">{t("addBill")}</Link>
        </Button>
      </div>
    </div>
  );
}
