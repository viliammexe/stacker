import Link from "next/link";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeftRight, Upload } from "lucide-react";

import { getAccounts, getTransactions } from "@/lib/queries/dashboard";
import { getCategoriesForLocale } from "@/lib/queries/categories";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import type { Locale } from "@/lib/i18n/config";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("transactions") };
}

export default async function TransactionsPage() {
  const t = await getTranslations("transactions");
  const tNav = await getTranslations("nav");
  const locale = (await getLocale()) as Locale;

  const [rows, accounts, categories] = await Promise.all([
    getTransactions({ limit: 200 }),
    getAccounts(),
    getCategoriesForLocale(locale),
  ]);

  const accountName = new Map(accounts.map((a) => [a.id, a.name]));
  const categoryName = new Map(categories.map((c) => [c.id, c.name]));
  const uncategorized = rows.filter((row) => !row.categoryId).length;

  return (
    <div className="space-y-5">
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold tracking-tight">
          {tNav("transactions")}
        </h1>
        {accounts.length > 0 && (
          <Button asChild size="sm">
            <Link href="/transactions/import">
              <Upload aria-hidden />
              {t("import")}
            </Link>
          </Button>
        )}
      </header>

      {rows.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center">
            <span
              aria-hidden
              className="bg-accent-wash text-primary mx-auto flex size-12 items-center justify-center rounded-xl"
            >
              <ArrowLeftRight className="size-6" />
            </span>
            <p className="mt-4 font-medium">{t("emptyTitle")}</p>
            <p className="text-muted-foreground mx-auto mt-1 max-w-xs text-sm">
              {accounts.length === 0 ? t("emptyNeedAccount") : t("emptyBody")}
            </p>
            <Button asChild className="mt-5">
              <Link href={accounts.length === 0 ? "/accounts/new" : "/transactions/import"}>
                {accounts.length === 0 ? t("addAccountFirst") : t("import")}
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          {uncategorized > 0 && (
            <p className="text-muted-foreground text-sm">
              {t("uncategorizedCount", { count: uncategorized })}
            </p>
          )}

          <Card className="py-0">
            <CardContent className="px-0">
              <ul className="divide-border divide-y">
                {rows.map((row) => (
                  <li
                    key={row.id}
                    className="hover:bg-muted/40 flex items-center gap-4 px-6 py-3 transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {row.description || row.merchant || "—"}
                      </p>
                      <p className="text-muted-foreground truncate text-xs">
                        {formatDate(row.postedOn, locale)}
                        {" · "}
                        {accountName.get(row.accountId) ?? "—"}
                        {" · "}
                        {row.categoryId
                          ? (categoryName.get(row.categoryId) ?? "—")
                          : t("uncategorized")}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "tabular shrink-0 text-sm font-semibold",
                        row.amountCents > 0 ? "text-positive" : "text-foreground",
                      )}
                    >
                      {formatMoney(row.amountCents, row.currency, locale, {
                        signDisplay: "always",
                      })}
                    </span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
