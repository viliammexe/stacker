import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { requireSession } from "@/lib/auth/session";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("dashboard");
  return { title: t("title") };
}

/**
 * Dashboard — the cash-flow forecast (PLAN.md §5.1).
 *
 * Phase 0 ships the shell only: there are no accounts, bills or transactions
 * tables yet, so there is nothing to forecast. Phase 1 replaces the empty
 * state with SafeToSpendCard / ForecastChart / UpcomingBillsList.
 */
export default async function DashboardPage() {
  const session = await requireSession();
  const t = await getTranslations("dashboard");
  const name = session.user.name?.trim() || session.user.email.split("@")[0]!;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-muted-foreground text-sm">{t("greeting", { name })}</p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>{t("emptyTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground text-sm">{t("emptyBody")}</p>
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2">
        {(["safeToSpend", "totalBalance"] as const).map((key) => (
          <Card key={key}>
            <CardHeader>
              <CardTitle className="text-muted-foreground text-sm font-medium">
                {t(key)}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground/60 text-2xl font-semibold tabular">
                —
              </p>
              <p className="text-muted-foreground mt-1 text-xs">{t("comingSoon")}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
